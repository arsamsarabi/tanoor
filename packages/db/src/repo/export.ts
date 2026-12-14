// What the per-user export reads. Every query is filtered by the user as owner here, so nothing of
// another account can reach the bundle; editor identities are deliberately not selected.
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { Executor } from '../client';
import {
  categories,
  collectionRecipes,
  collections,
  cookingNotes,
  mediaAssets,
  mediaVariants,
  recipes,
  recipeTags,
  recipeVersions,
  tags,
} from '../schema';
import type { RecipeRow } from './recipes';

/** All of the user's own recipes (the library list is capped at 50), oldest first. */
export function listRecipesForExport(db: Executor, userId: string): Promise<RecipeRow[]> {
  return db
    .select()
    .from(recipes)
    .where(eq(recipes.ownerUserId, userId))
    .orderBy(asc(recipes.dateCreated), asc(recipes.id));
}

/** Every version of the user's own recipes, without who edited it. */
export function listVersionsForExport(
  db: Executor,
  userId: string,
): Promise<
  Pick<typeof recipeVersions.$inferSelect, 'recipeId' | 'version' | 'dateCreated' | 'changedFields' | 'snapshot'>[]
> {
  return db
    .select({
      recipeId: recipeVersions.recipeId,
      version: recipeVersions.version,
      dateCreated: recipeVersions.dateCreated,
      changedFields: recipeVersions.changedFields,
      snapshot: recipeVersions.snapshot,
    })
    .from(recipeVersions)
    .innerJoin(recipes, eq(recipes.id, recipeVersions.recipeId))
    .where(eq(recipes.ownerUserId, userId))
    .orderBy(asc(recipeVersions.version));
}

/** The user's own notes on the user's own recipes. */
export function listOwnNotesForExport(db: Executor, userId: string): Promise<{ recipeId: string; text: string }[]> {
  return db
    .select({ recipeId: cookingNotes.recipeId, text: cookingNotes.text })
    .from(cookingNotes)
    .innerJoin(recipes, eq(recipes.id, cookingNotes.recipeId))
    .where(and(eq(cookingNotes.userId, userId), eq(recipes.ownerUserId, userId)));
}

/** The stored originals of the photos the user uploaded. */
export function listOriginalsForExport(
  db: Executor,
  userId: string,
  /** Also these, whoever uploaded them: the photos on the user's pantry. */
  alsoIds: string[] = [],
): Promise<{ id: string; identifier: string | null; storageKey: string; width: number; height: number }[]> {
  return db
    .select({
      id: mediaAssets.id,
      identifier: mediaAssets.identifier,
      storageKey: mediaVariants.storageKey,
      width: mediaAssets.width,
      height: mediaAssets.height,
    })
    .from(mediaAssets)
    .innerJoin(mediaVariants, and(eq(mediaVariants.assetId, mediaAssets.id), eq(mediaVariants.kind, 'original')))
    .where(or(eq(mediaAssets.ownerUserId, userId), inArray(mediaAssets.id, alsoIds)));
}

/** The number of a recipe version, from its id (an adaptation records the id it started from). */
export async function findVersionNumber(db: Executor, versionId: string): Promise<number | undefined> {
  const [row] = await db
    .select({ version: recipeVersions.version })
    .from(recipeVersions)
    .where(eq(recipeVersions.id, versionId));
  return row?.version;
}

/**
 * How the user filed their own recipes: category name, tag names and the names of the user's collections
 * holding each. Only the user's own categories, tags and collections on the user's own recipes; no ids.
 */
export async function listFilingForExport(
  db: Executor,
  userId: string,
): Promise<{
  category: Map<string, string>;
  tags: Map<string, string[]>;
  collections: Map<string, string[]>;
}> {
  const [cats, tagRows, colRows] = await Promise.all([
    db
      .select({ recipeId: recipes.id, name: categories.name })
      .from(recipes)
      .innerJoin(categories, and(eq(categories.id, recipes.categoryId), eq(categories.ownerUserId, userId)))
      .where(eq(recipes.ownerUserId, userId)),
    db
      .select({ recipeId: recipeTags.recipeId, name: tags.name })
      .from(recipeTags)
      .innerJoin(tags, and(eq(tags.id, recipeTags.tagId), eq(tags.ownerUserId, userId)))
      .innerJoin(recipes, and(eq(recipes.id, recipeTags.recipeId), eq(recipes.ownerUserId, userId)))
      .orderBy(asc(tags.name)),
    db
      .select({ recipeId: collectionRecipes.recipeId, name: collections.name })
      .from(collectionRecipes)
      .innerJoin(
        collections,
        and(eq(collections.id, collectionRecipes.collectionId), eq(collections.ownerUserId, userId)),
      )
      .innerJoin(recipes, and(eq(recipes.id, collectionRecipes.recipeId), eq(recipes.ownerUserId, userId)))
      .orderBy(asc(collections.name)),
  ]);
  const group = (rows: { recipeId: string; name: string }[]): Map<string, string[]> => {
    const m = new Map<string, string[]>();
    for (const r of rows) m.set(r.recipeId, [...(m.get(r.recipeId) ?? []), r.name]);
    return m;
  };
  return {
    category: new Map(cats.map((c) => [c.recipeId, c.name])),
    tags: group(tagRows),
    collections: group(colRows),
  };
}
