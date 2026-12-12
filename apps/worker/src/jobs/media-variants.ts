// Makes an upload's variants (ARCH §8): idempotent, ids-only payload, persisted state, poison-pill
// isolation. A photo that can't be decoded is marked failed at once; any other error is retried by
// pg-boss and marks the asset failed only on the last attempt.
import { log } from '@tanoor/core/log';
import { storageKey, VARIANT_KINDS } from '@tanoor/core/media';
import { type Db, repo } from '@tanoor/db';
import { type MediaStorage, PIPELINE_VERSION, variant } from '@tanoor/media';

export interface MediaDeps {
  db: Db;
  storage: MediaStorage;
}

export const UNREADABLE_PHOTO = "This photo couldn't be processed. Try uploading it again.";
const GAVE_UP = "This photo couldn't be processed right now. Try uploading it again.";

class Unreadable extends Error {}

/** `lastAttempt`: pg-boss won't retry, so a failure now is final. */
export async function makeVariants(deps: MediaDeps, assetId: string, lastAttempt: boolean): Promise<void> {
  const started = Date.now();
  const asset = await repo.findAsset(deps.db, assetId);
  if (!asset || asset.state === 'ready') return;
  try {
    await repo.setAssetState(deps.db, assetId, 'processing');
    const original = await repo.findVariant(deps.db, assetId, 'original');
    const bytes = original && (await deps.storage.get(original.storageKey));
    if (!bytes) throw new Unreadable('original missing');
    for (const kind of VARIANT_KINDS) {
      const out = await variant(bytes, kind).catch((err: unknown) => {
        throw new Unreadable(err instanceof Error ? err.message : String(err));
      });
      const key = storageKey(assetId, kind, PIPELINE_VERSION);
      await deps.storage.put(key, out.data);
      await repo.upsertVariant(deps.db, {
        assetId,
        kind,
        storageKey: key,
        width: out.width,
        height: out.height,
        bytes: out.data.length,
        pipelineVersion: PIPELINE_VERSION,
      });
    }
    await repo.setAssetState(deps.db, assetId, 'ready');
    log.info('media variants ready', { assetId, ms: Date.now() - started });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (err instanceof Unreadable || lastAttempt) {
      log.warn('media variants failed', { assetId, reason, ms: Date.now() - started });
      await repo.setAssetState(deps.db, assetId, 'failed', err instanceof Unreadable ? UNREADABLE_PHOTO : GAVE_UP);
      return;
    }
    throw err;
  }
}
