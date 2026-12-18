// Media rows. Thin data access: who may read an asset is the server's rule (recipe visibility).
import type { MediaKind, MediaState } from '@tanoor/core/media';
import { and, eq, inArray, isNull, lt, notExists, or, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { households, mediaAssets, mediaVariants, shoppingListItems, users } from '../schema';

export type MediaAssetRow = typeof mediaAssets.$inferSelect;
export type MediaVariantRow = typeof mediaVariants.$inferSelect;

export async function insertAsset(
  db: Executor,
  values: Pick<typeof mediaAssets.$inferInsert, 'id' | 'identifier' | 'ownerUserId' | 'width' | 'height'>,
): Promise<MediaAssetRow> {
  const [row] = await db.insert(mediaAssets).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  return row;
}

export async function findAsset(db: Executor, id: string): Promise<MediaAssetRow | undefined> {
  return (await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)))[0];
}

/** The user's photos: id, where it was first made and the recipe it is on. */
export function listOwnAssets(
  db: Executor,
  ownerUserId: string,
): Promise<Pick<MediaAssetRow, 'id' | 'identifier' | 'recipeId'>[]> {
  return db
    .select({ id: mediaAssets.id, identifier: mediaAssets.identifier, recipeId: mediaAssets.recipeId })
    .from(mediaAssets)
    .where(eq(mediaAssets.ownerUserId, ownerUserId));
}

export async function setAssetState(
  db: Executor,
  id: string,
  state: MediaState,
  failure: string | null = null,
): Promise<void> {
  await db.update(mediaAssets).set({ state, failure }).where(eq(mediaAssets.id, id));
}

/** Insert or replace one stored file of an asset; running it twice leaves one row. */
export async function upsertVariant(db: Executor, values: MediaVariantRow): Promise<void> {
  const { assetId, kind, ...rest } = values;
  await db
    .insert(mediaVariants)
    .values(values)
    .onConflictDoUpdate({ target: [mediaVariants.assetId, mediaVariants.kind], set: rest });
}

export async function findVariant(
  db: Executor,
  assetId: string,
  kind: MediaKind,
): Promise<MediaVariantRow | undefined> {
  return (
    await db
      .select()
      .from(mediaVariants)
      .where(and(eq(mediaVariants.assetId, assetId), eq(mediaVariants.kind, kind)))
  )[0];
}

/**
 * Attaches the owner's assets to a recipe: those not attached yet, or already on this recipe.
 * Returns the ids that are now on the recipe; any id missing from it may not be used there.
 */
export async function attachAssets(
  db: Executor,
  recipeId: string,
  ownerUserId: string,
  ids: readonly string[],
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .update(mediaAssets)
    .set({ recipeId })
    .where(
      and(
        inArray(mediaAssets.id, [...ids]),
        eq(mediaAssets.ownerUserId, ownerUserId),
        or(isNull(mediaAssets.recipeId), eq(mediaAssets.recipeId, recipeId)),
      ),
    )
    .returning({ id: mediaAssets.id });
  return rows.map((r) => r.id);
}

/** Not on a recipe, and nobody's profile photo, household picture or pantry item's photo. */
const unused = (db: Executor): SQL | undefined =>
  and(
    isNull(mediaAssets.recipeId),
    notExists(
      db
        .select({ one: sql`1` })
        .from(users)
        .where(eq(users.image, sql`${mediaAssets.id}::text`)),
    ),
    notExists(
      db
        .select({ one: sql`1` })
        .from(households)
        .where(eq(households.image, sql`${mediaAssets.id}::text`)),
    ),
    notExists(db.select({ one: sql`1` }).from(shoppingListItems).where(eq(shoppingListItems.image, mediaAssets.id))),
  );

/** Unattached assets created before `before`, oldest first, with the storage keys of their files. */
export async function listUnattachedBefore(
  db: Executor,
  before: Date,
  limit: number,
): Promise<{ id: string; storageKeys: string[] }[]> {
  const assets = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(and(unused(db), lt(mediaAssets.dateCreated, before)))
    .orderBy(mediaAssets.dateCreated)
    .limit(limit);
  if (assets.length === 0) return [];
  const files = await db
    .select({ assetId: mediaVariants.assetId, storageKey: mediaVariants.storageKey })
    .from(mediaVariants)
    .where(
      inArray(
        mediaVariants.assetId,
        assets.map((a) => a.id),
      ),
    );
  return assets.map((a) => ({
    id: a.id,
    storageKeys: files.filter((f) => f.assetId === a.id).map((f) => f.storageKey),
  }));
}

/**
 * Deletes those of `ids` that are still unattached (their variant rows go with them) and returns
 * their ids. Delete the files only for these: an asset a save attached meanwhile keeps its files.
 */
export async function deleteUnattached(db: Executor, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .delete(mediaAssets)
    .where(and(inArray(mediaAssets.id, [...ids]), unused(db)))
    .returning({ id: mediaAssets.id });
  return rows.map((r) => r.id);
}

/** Storage keys of every file behind the photos this user uploaded, read before their account is deleted. */
export async function listStorageKeysOf(db: Executor, userId: string): Promise<string[]> {
  const files = await db
    .select({ key: mediaVariants.storageKey })
    .from(mediaVariants)
    .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVariants.assetId))
    .where(eq(mediaAssets.ownerUserId, userId));
  return files.map((f) => f.key);
}
