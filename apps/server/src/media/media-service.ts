// Uploads and reads. An upload is made safe (normalise) before anything is stored, then its row, its
// original and its variants job are written in one transaction (ARCH §8.4). A variant is readable by
// the uploader, by anyone who can read the recipe whose current document names it (ARCH §8.10), by the
// members of a household whose picture it is, or by whoever may view the pantry it is in; everyone else gets
// "not found", as for recipes.
import { NotFoundError } from '@tanoor/core/errors';
import { storageKey, type VariantKind } from '@tanoor/core/media';
import { mediaIdsOf } from '@tanoor/core/recipes';
import { type Db, type Executor, repo } from '@tanoor/db';
import { type MediaStorage, normalise, PIPELINE_VERSION } from '@tanoor/media';
import { adminMayReview, documentOf, mayRead } from '@/recipes';

export interface MediaDeps {
  storage: MediaStorage;
  /** Enqueues the variants job on `tx`, so it commits or rolls back with the upload. */
  enqueueVariants: (tx: Executor, assetId: string) => Promise<void>;
}

const notFound = (): NotFoundError => new NotFoundError('Photo not found');

export async function upload(
  db: Db,
  deps: MediaDeps,
  ownerUserId: string,
  bytes: Uint8Array,
  identifier: string | null = null,
): Promise<repo.MediaAssetRow> {
  const original = await normalise(bytes);
  const id = crypto.randomUUID();
  const key = storageKey(id, 'original', PIPELINE_VERSION);
  return db.transaction(async (tx) => {
    const asset = await repo.insertAsset(tx, {
      id,
      identifier,
      ownerUserId,
      width: original.width,
      height: original.height,
    });
    await repo.upsertVariant(tx, {
      assetId: id,
      kind: 'original',
      storageKey: key,
      width: original.width,
      height: original.height,
      bytes: original.data.length,
      pipelineVersion: PIPELINE_VERSION,
    });
    // shortcut: a commit that fails after this put leaves the file with no row; add an orphan-file
    // sweep if that ever shows up on disk.
    await deps.storage.put(key, original.data);
    await deps.enqueueVariants(tx, id);
    return asset;
  });
}

/** The uploader's own asset, for polling its state. */
export async function getOwnAsset(db: Db, id: string, userId: string): Promise<repo.MediaAssetRow> {
  const asset = await repo.findAsset(db, id);
  if (!asset || asset.ownerUserId !== userId) throw notFound();
  return asset;
}

export interface VariantFile {
  bytes: Uint8Array;
  /** Shared caches may keep it: the photo is on a Public recipe. */
  isPublic: boolean;
}

export async function readVariant(
  db: Db,
  storage: MediaStorage,
  id: string,
  kind: VariantKind,
  viewerId: string | null,
): Promise<VariantFile> {
  const asset = await repo.findAsset(db, id);
  if (asset?.state !== 'ready') throw notFound();
  const recipe = asset.recipeId ? await repo.findRecipe(db, asset.recipeId) : undefined;
  const onRecipe = Boolean(recipe && mediaIdsOf(documentOf(recipe)).includes(id));
  const readable =
    asset.ownerUserId === viewerId ||
    (viewerId !== null && (await repo.isHouseholdPictureFor(db, id, viewerId))) ||
    (viewerId !== null && (await repo.isPantryPhotoFor(db, id, viewerId))) ||
    (await repo.isPublicProfilePicture(db, id)) ||
    (recipe && onRecipe && ((await mayRead(db, recipe, viewerId)) || (await adminMayReview(db, recipe, viewerId))));
  if (!readable) throw notFound();
  const variant = await repo.findVariant(db, id, kind);
  const bytes = variant && (await storage.get(variant.storageKey));
  if (!bytes) throw notFound();
  return { bytes, isPublic: Boolean(recipe && onRecipe && recipe.visibility === 'public' && !recipe.hiddenAt) };
}
