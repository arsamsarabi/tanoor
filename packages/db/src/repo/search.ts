// The SearchRecipesQuery port (packages/core/src/recipes/search.ts), implemented on Postgres full-text
// search and plain predicates. The scope decides who may be listed; nothing the client sends can widen it.
import {
  type ExploreShow,
  POPULAR_DAYS,
  type RecipeFilters,
  type SearchPage,
  type SearchRecipesQuery,
  type SearchResult,
  type SearchScope,
} from '@tanoor/core/recipes';
import {
  and,
  arrayContains,
  arrayOverlaps,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  ne,
  not,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { Executor } from '../client';
import {
  collectionRecipes,
  collections,
  recipeFavourites,
  recipes,
  recipeTags,
  tags,
  userBlocks,
  users,
} from '../schema';
import { collectionGranted, grantedTo } from './grants';
import { followsOwner } from './social';

/** The columns a list card needs, plus the Explore extras. Explicit: never the whole row. */
export interface SearchRow {
  id: string;
  name: string;
  image: string | null;
  visibility: (typeof recipes.$inferSelect)['visibility'];
  prepTime: string | null;
  cookTime: string | null;
  totalTime: string | null;
  suitableForDiet: (typeof recipes.$inferSelect)['suitableForDiet'];
  allergens: (typeof recipes.$inferSelect)['allergens'];
  dateModified: Date;
  datePublished: Date | null;
  authorName: string;
  favouriteCount: number;
  adaptationCount: number;
  isFavourite: boolean;
}

/** Escapes LIKE's wildcards (and the escape character itself) so a typed term matches literally. */
export const likeLiteral = (term: string): string => term.replace(/[\\%_]/g, (c) => `\\${c}`);

/** `a:* & b:*`. The terms come from parseSearchText (letters and digits only), and it is bound as a parameter. */
const tsquery = (terms: readonly string[]): SQL => sql`to_tsquery('simple', ${terms.map((t) => `${t}:*`).join(' & ')})`;

/**
 * What canRead allows: the user's own, else not hidden by an admin and Public or Unlisted, or granted to
 * them, or Followers of an owner they follow. A list of what is allowed, so a new visibility opens nothing.
 */
export const readableBy = (userId: string): SQL =>
  or(
    eq(recipes.ownerUserId, userId),
    and(
      isNull(recipes.hiddenAt),
      or(
        inArray(recipes.visibility, ['public', 'unlisted']),
        grantedTo(userId),
        and(eq(recipes.visibility, 'followers'), followsOwner(userId)),
      ),
    ),
  ) as SQL;

/**
 * A collection's members the user may be shown: the collection is theirs or shared with them. In someone
 * else's, a third cook's recipe shows only when Public, the viewer's own or granted to them: the owner saving
 * another's Unlisted link must not hand it to the whole household.
 */
export const listedInCollection = (userId: string, collectionId: string): SQL =>
  and(
    readableBy(userId),
    exists(
      sql`(select 1 from ${collectionRecipes} join ${collections} on ${collections.id} = ${collectionRecipes.collectionId}
        where ${collectionRecipes.recipeId} = ${recipes.id} and ${collections.id} = ${collectionId} and (
          ${collections.ownerUserId} = ${userId}
          or (${collectionGranted(userId)} and (
            ${recipes.ownerUserId} = ${collections.ownerUserId} or ${recipes.ownerUserId} = ${userId}
            or ${recipes.visibility} = 'public' or ${grantedTo(userId)}))))`,
    ),
  ) as SQL;

/**
 * Explore's Show filter, one case per value (the list is EXPLORE_SHOWS in core). Everyone is Public only. The
 * others need a signed-in viewer and fail closed (false) without one. Following reuses the read rule plus the
 * follow, so it adds Followers recipes but never Unlisted or Private, and drops a cook blocked either way.
 */
export function exploreCondition(viewerId: string | null, show: ExploreShow): SQL {
  const listed = and(eq(recipes.visibility, 'public'), isNull(recipes.hiddenAt)) as SQL;
  if (show === 'everyone') return listed;
  if (!viewerId) return sql`false`;
  switch (show) {
    case 'hearted':
      return and(
        listed,
        exists(
          sql`(select 1 from ${recipeFavourites} where ${recipeFavourites.recipeId} = ${recipes.id} and ${recipeFavourites.userId} = ${viewerId})`,
        ),
      ) as SQL;
    case 'following':
      return and(
        isNull(recipes.hiddenAt),
        inArray(recipes.visibility, ['public', 'followers']),
        readableBy(viewerId),
        followsOwner(viewerId),
        sql`not exists (select 1 from ${userBlocks} b where (b.user_id = ${viewerId} and b.blocks_user_id = ${recipes.ownerUserId})
          or (b.user_id = ${recipes.ownerUserId} and b.blocks_user_id = ${viewerId}))`,
      ) as SQL;
    case 'remixes':
      // Public recipes other cooks adapted from one of the viewer's own (schema.org isBasedOn). The original may
      // be gone: the link has no foreign key, so it must still exist and be the viewer's.
      return and(
        listed,
        ne(recipes.ownerUserId, viewerId),
        exists(sql`(select 1 from recipes p where p.id = ${recipes.parentRecipeId} and p.owner_user_id = ${viewerId})`),
        sql`not exists (select 1 from ${userBlocks} b where (b.user_id = ${viewerId} and b.blocks_user_id = ${recipes.ownerUserId})
          or (b.user_id = ${recipes.ownerUserId} and b.blocks_user_id = ${viewerId}))`,
      ) as SQL;
    default: {
      const unknown: never = show;
      throw new Error(`unknown Show value ${unknown}`);
    }
  }
}

/** Who may be listed: the same rule as isListedOn, plus a collection's readable members. */
function scopeCondition(scope: SearchScope, favourite: boolean): SQL {
  switch (scope.kind) {
    case 'library':
      // Favourites may be someone else's recipes, listed only while the user can still read them.
      return favourite ? readableBy(scope.userId) : eq(recipes.ownerUserId, scope.userId);
    case 'explore':
      return exploreCondition(scope.viewerId, scope.show);
    case 'cook':
      return and(
        isNull(recipes.hiddenAt),
        or(
          eq(recipes.visibility, 'public'),
          scope.viewerId ? and(eq(recipes.visibility, 'followers'), followsOwner(scope.viewerId)) : undefined,
        ),
      ) as SQL;
    case 'collection':
      return listedInCollection(scope.userId, scope.collectionId);
  }
}

function conditions(scope: SearchScope, f: RecipeFilters): (SQL | undefined)[] {
  const userId = scope.kind === 'library' || scope.kind === 'collection' ? scope.userId : null;
  const text = f.terms.length ? tsquery(f.terms) : null;
  // The library also matches the owner's own tag names; Explore never sees anyone's labels.
  const ownTags = sql`(select to_tsvector('simple', coalesce(string_agg(${tags.name}, ' '), '')) from ${recipeTags} join ${tags} on ${tags.id} = ${recipeTags.tagId} where ${recipeTags.recipeId} = ${recipes.id} and ${tags.ownerUserId} = ${userId})`;
  return [
    scopeCondition(scope, Boolean(f.favourite)),
    f.authorId ? eq(recipes.ownerUserId, f.authorId) : undefined,
    text
      ? userId
        ? sql`(${recipes.searchVector} || ${ownTags}) @@ ${text}`
        : sql`${recipes.searchVector} @@ ${text}`
      : undefined,
    ...f.ingredients.map((i) => ilike(recipes.ingredientText, `%${likeLiteral(i)}%`)),
    f.maxMinutes === undefined ? undefined : sql`${recipes.totalMinutes} <= ${f.maxMinutes}`,
    f.difficulty ? eq(recipes.difficulty, f.difficulty) : undefined,
    f.cuisine ? sql`lower(${recipes.recipeCuisine}) = lower(${f.cuisine})` : undefined,
    f.diet.length ? arrayContains(recipes.suitableForDiet, [...f.diet]) : undefined,
    f.allergenFree.length ? not(arrayOverlaps(recipes.allergens, [...f.allergenFree])) : undefined,
    // Labels, collections and favourites belong to the library's owner and are ignored anywhere else.
    userId && f.categoryId ? eq(recipes.categoryId, f.categoryId) : undefined,
    userId && f.tagId
      ? exists(
          sql`(select 1 from ${recipeTags} join ${tags} on ${tags.id} = ${recipeTags.tagId} where ${recipeTags.recipeId} = ${recipes.id} and ${recipeTags.tagId} = ${f.tagId} and ${tags.ownerUserId} = ${userId})`,
        )
      : undefined,
    userId && f.favourite
      ? exists(
          sql`(select 1 from ${recipeFavourites} where ${recipeFavourites.recipeId} = ${recipes.id} and ${recipeFavourites.userId} = ${userId})`,
        )
      : undefined,
  ];
}

function order(
  scope: SearchScope,
  f: RecipeFilters,
  page: SearchPage,
  favouriteCount: SQL<number>,
  adaptationCount: SQL<number>,
): SQL[] {
  if (scope.kind === 'cook')
    return [sql`coalesce(${recipes.datePublished}, ${recipes.dateModified}) desc`, desc(recipes.id)];
  if (scope.kind !== 'explore') {
    const rank = f.terms.length ? [sql`ts_rank(${recipes.searchVector}, ${tsquery(f.terms)}) desc`] : [];
    return [...rank, desc(recipes.dateModified), desc(recipes.id)];
  }
  const tail = [desc(recipes.id)];
  // Followers recipes have no datePublished: fall back to the last change so the feed stays newest first.
  const published = sql`coalesce(${recipes.datePublished}, ${recipes.dateModified}) desc`;
  switch (page.sort) {
    case 'updated':
      return [desc(recipes.dateModified), ...tail];
    case 'favourited':
      return [sql`${favouriteCount} desc`, published, ...tail];
    case 'adapted':
      return [sql`${adaptationCount} desc`, published, ...tail];
    case 'popular':
      return [
        sql`(select count(*)::int from ${recipeFavourites} where ${recipeFavourites.recipeId} = ${recipes.id} and ${recipeFavourites.dateCreated} > now() - make_interval(days => ${POPULAR_DAYS})) desc`,
        published,
        ...tail,
      ];
    default:
      return [published, ...tail];
  }
}

export function searchRecipes(db: Executor): SearchRecipesQuery<SearchRow> {
  return async (scope: SearchScope, filters: RecipeFilters, page: SearchPage): Promise<SearchResult<SearchRow>> => {
    const viewerId = scope.kind === 'library' || scope.kind === 'collection' ? scope.userId : scope.viewerId;
    const favouriteCount = sql<number>`(select count(*)::int from ${recipeFavourites} where ${recipeFavourites.recipeId} = ${recipes.id})`;
    const adaptationCount = sql<number>`(select count(*)::int from recipes as child where child.parent_recipe_id = ${recipes.id} and child.hidden_at is null)`;
    const rows = await db
      .select({
        id: recipes.id,
        name: recipes.name,
        image: recipes.image,
        visibility: recipes.visibility,
        prepTime: recipes.prepTime,
        cookTime: recipes.cookTime,
        totalTime: recipes.totalTime,
        suitableForDiet: recipes.suitableForDiet,
        allergens: recipes.allergens,
        dateModified: recipes.dateModified,
        datePublished: recipes.datePublished,
        authorName: users.name,
        favouriteCount,
        adaptationCount,
        isFavourite: viewerId
          ? sql<boolean>`exists (select 1 from ${recipeFavourites} where ${recipeFavourites.recipeId} = ${recipes.id} and ${recipeFavourites.userId} = ${viewerId})`
          : sql<boolean>`false`,
      })
      .from(recipes)
      .innerJoin(users, eq(users.id, recipes.ownerUserId))
      .where(and(...conditions(scope, filters)))
      .orderBy(...order(scope, filters, page, favouriteCount, adaptationCount))
      .limit(page.limit + 1)
      .offset(page.offset);
    const more = rows.length > page.limit;
    return { rows: more ? rows.slice(0, page.limit) : rows, nextOffset: more ? page.offset + page.limit : null };
  };
}
