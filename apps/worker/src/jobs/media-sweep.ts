// The daily sweep: deletes uploads never saved into a recipe and the photos of deleted recipes, once
// they have been unattached for a day. Rows go first, then files, so a photo attached meanwhile keeps
// its files.
import { log } from '@tanoor/core/log';
import { UNATTACHED_TTL_MS } from '@tanoor/core/media';
import { repo } from '@tanoor/db';
import type { MediaDeps } from './media-variants';

const BATCH = 500;

export async function sweepMedia(deps: MediaDeps, now: Date = new Date()): Promise<number> {
  const before = new Date(now.getTime() - UNATTACHED_TTL_MS);
  let removed = 0;
  let failedFiles = 0;
  for (;;) {
    const found = await repo.listUnattachedBefore(deps.db, before, BATCH);
    if (found.length === 0) break;
    const gone = new Set(
      await repo.deleteUnattached(
        deps.db,
        found.map((f) => f.id),
      ),
    );
    for (const asset of found.filter((f) => gone.has(f.id))) {
      for (const key of asset.storageKeys) {
        // A file left behind costs disk, not correctness: its row is gone, so nothing serves it.
        await deps.storage.delete(key).catch(() => failedFiles++);
      }
    }
    removed += gone.size;
    if (found.length < BATCH) break;
  }
  log.info('media sweep done', { removed, failedFiles });
  return removed;
}
