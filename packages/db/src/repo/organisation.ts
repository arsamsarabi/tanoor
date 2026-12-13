// Categories, tags, collections and favourites. Every query on a user's own rows filters by owner.
import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { categories, collectionRecipes, collections, recipeFavourites, recipes, recipeTags, tags } from '../schema';
import { collectionGranted } from './grants';
import { listedInCollection, readableBy } from './search';

/** The three per-user name lists share one shape. */
export type NamedKind = 'categories' | 'tags' | 'collections';
const table = { categories, tags, collections } as const;

export interface NamedRow {
  id: string;
  name: string;
  recipeCount: number;
}

/** True for a unique-constraint violation, whether or not Drizzle wrapped it. */
export function isUniqueViolation(e: unknown): boolean {
  const code = (x: unknown): unknown =>
    typeof x === 'object' && x !== null ? (x as { code?: unknown }).code : undefined;
  return code(e) === '23505' || code((e as { cause?: unknown } | null)?.cause) === '23505';
}

// The outer table is named in plain SQL: Drizzle leaves column names unqualified in a single-table select,
// which would read as the subquery's own columns.
/** What the owner's recipes in each list amount to. A collection counts only what the owner can still read. */
const recipeCount = (kind: NamedKind, ownerId: string): ReturnType<typeof sql<number>> => {
  switch (kind) {
    case 'categories':
      return sql<number>`(select count(*)::int from ${recipes} where ${recipes.categoryId} = categories.id)`;
    case 'tags':
      return sql<number>`(select count(*)::int from ${recipeTags} where ${recipeTags.tagId} = tags.id)`;
    case 'collections':
      return sql<number>`(select count(*)::int from ${collectionRecipes} join ${recipes} on ${recipes.id} = ${collectionRecipes.recipeId} where ${collectionRecipes.collectionId} = collections.id and ${readableBy(ownerId)})`;
  }
};

export async function listNamed(db: Executor, kind: NamedKind, ownerId: string): Promise<NamedRow[]> {
  const t = table[kind];
  return db
    .select({ id: t.id, name: t.name, recipeCount: recipeCount(kind, ownerId) })
    .from(t)
    .where(eq(t.ownerUserId, ownerId))
    .orderBy(asc(sql`lower(${t.name})`), asc(t.id));
}

/** A collection the user owns or a grant reaches, counting what they may be shown in it. */
export async function findCollectionFor(
  db: Executor,
  id: string,
  userId: string,
): Promise<(NamedRow & { ownerUserId: string | null }) | undefined> {
  const [row] = await db
    .select({
      id: collections.id,
      name: collections.name,
      ownerUserId: collections.ownerUserId,
      recipeCount: sql<number>`(select count(*)::int from ${recipes} where ${listedInCollection(userId, id)})`,
    })
    .from(collections)
    .where(and(eq(collections.id, id), or(eq(collections.ownerUserId, userId), collectionGranted(userId))));
  return row;
}

export async function countNamed(db: Executor, kind: NamedKind, ownerId: string): Promise<number> {
  const t = table[kind];
  const [row] = await db.select({ n: count() }).from(t).where(eq(t.ownerUserId, ownerId));
  return row?.n ?? 0;
}

export async function insertNamed(db: Executor, kind: NamedKind, ownerId: string, name: string): Promise<NamedRow> {
  const id = crypto.randomUUID();
  await db.insert(table[kind]).values({ id, ownerUserId: ownerId, name });
  return { id, name, recipeCount: 0 };
}

/** The owner's row renamed; undefined when they have none with that id. */
export async function renameNamed(
  db: Executor,
  kind: NamedKind,
  id: string,
  ownerId: string,
  name: string,
): Promise<boolean> {
  const t = table[kind];
  const done = await db
    .update(t)
    .set({ name })
    .where(and(eq(t.id, id), eq(t.ownerUserId, ownerId)))
    .returning({ id: t.id });
  return done.length > 0;
}

export async function deleteNamed(db: Executor, kind: NamedKind, id: string, ownerId: string): Promise<boolean> {
  const t = table[kind];
  const done = await db
    .delete(t)
    .where(and(eq(t.id, id), eq(t.ownerUserId, ownerId)))
    .returning({ id: t.id });
  return done.length > 0;
}

/** The owner's rows among `ids`, so a caller can tell whether any id is someone else's. */
export async function ownedNamed(
  db: Executor,
  kind: NamedKind,
  ownerId: string,
  ids: readonly string[],
): Promise<{ id: string; name: string }[]> {
  if (ids.length === 0) return [];
  const t = table[kind];
  return db
    .select({ id: t.id, name: t.name })
    .from(t)
    .where(and(eq(t.ownerUserId, ownerId), inArray(t.id, [...ids])));
}

/** Replaces the recipe's category and tags. The caller has checked that the ids are the owner's. */
export async function setLabels(
  db: Executor,
  recipeId: string,
  categoryId: string | null,
  tagIds: readonly string[],
): Promise<void> {
  await db.update(recipes).set({ categoryId }).where(eq(recipes.id, recipeId));
  await db.delete(recipeTags).where(eq(recipeTags.recipeId, recipeId));
  if (tagIds.length) await db.insert(recipeTags).values(tagIds.map((tagId) => ({ recipeId, tagId })));
}

export async function tagsOf(db: Executor, recipeId: string): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: tags.id, name: tags.name })
    .from(recipeTags)
    .innerJoin(tags, eq(tags.id, recipeTags.tagId))
    .where(eq(recipeTags.recipeId, recipeId))
    .orderBy(asc(sql`lower(${tags.name})`));
}

export async function categoryOf(
  db: Executor,
  categoryId: string | null,
): Promise<{ id: string; name: string } | null> {
  if (!categoryId) return null;
  return (
    (
      await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(eq(categories.id, categoryId))
    )[0] ?? null
  );
}

/** The viewer's own collections that hold the recipe. */
export async function collectionsHolding(
  db: Executor,
  userId: string,
  recipeId: string,
): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: collections.id, name: collections.name })
    .from(collectionRecipes)
    .innerJoin(collections, eq(collections.id, collectionRecipes.collectionId))
    .where(and(eq(collectionRecipes.recipeId, recipeId), eq(collections.ownerUserId, userId)))
    .orderBy(asc(sql`lower(${collections.name})`));
}

/** Idempotent. The caller has checked the collection is the user's and the recipe readable by them. */
export async function addToCollection(db: Executor, collectionId: string, recipeId: string): Promise<void> {
  await db.insert(collectionRecipes).values({ collectionId, recipeId }).onConflictDoNothing();
}

export async function removeFromCollection(db: Executor, collectionId: string, recipeId: string): Promise<void> {
  await db
    .delete(collectionRecipes)
    .where(and(eq(collectionRecipes.collectionId, collectionId), eq(collectionRecipes.recipeId, recipeId)));
}

export async function setFavourite(db: Executor, userId: string, recipeId: string, on: boolean): Promise<void> {
  if (on) await db.insert(recipeFavourites).values({ userId, recipeId }).onConflictDoNothing();
  else
    await db
      .delete(recipeFavourites)
      .where(and(eq(recipeFavourites.userId, userId), eq(recipeFavourites.recipeId, recipeId)));
}

export async function isFavourite(db: Executor, userId: string, recipeId: string): Promise<boolean> {
  const rows = await db
    .select({ n: count() })
    .from(recipeFavourites)
    .where(and(eq(recipeFavourites.userId, userId), eq(recipeFavourites.recipeId, recipeId)));
  return (rows[0]?.n ?? 0) > 0;
}
