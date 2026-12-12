// What the per-user export reads. Every query is filtered by the user as owner here, so nothing of
// another account can reach the bundle; editor identities are deliberately not selected.
import { and, asc, eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { cookingNotes, mediaAssets, mediaVariants, recipes, recipeVersions } from '../schema';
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
): Promise<{ id: string; storageKey: string; width: number; height: number }[]> {
  return db
    .select({
      id: mediaAssets.id,
      storageKey: mediaVariants.storageKey,
      width: mediaAssets.width,
      height: mediaAssets.height,
    })
    .from(mediaAssets)
    .innerJoin(mediaVariants, and(eq(mediaVariants.assetId, mediaAssets.id), eq(mediaVariants.kind, 'original')))
    .where(eq(mediaAssets.ownerUserId, userId));
}

/** The number of a recipe version, from its id (an adaptation records the id it started from). */
export async function findVersionNumber(db: Executor, versionId: string): Promise<number | undefined> {
  const [row] = await db
    .select({ version: recipeVersions.version })
    .from(recipeVersions)
    .where(eq(recipeVersions.id, versionId));
  return row?.version;
}
