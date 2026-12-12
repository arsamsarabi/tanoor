// The job worker: pg-boss consumers. Runs as its own process and container (same image as the API).
import { errorFields, log } from '@tanoor/core/log';
import {
  MEDIA_SWEEP_JOB,
  MEDIA_VARIANTS_JOB,
  MEDIA_VARIANTS_QUEUE,
  type MediaVariantsPayload,
} from '@tanoor/core/media';
import { createDb } from '@tanoor/db';
import { LocalStorage } from '@tanoor/media';
import { type JobWithMetadata, PgBoss } from 'pg-boss';
import { sweepMedia } from './jobs/media-sweep';
import { type MediaDeps, makeVariants } from './jobs/media-variants';

const url: string | undefined = process.env.DATABASE_URL;
if (!url) {
  log.error('DATABASE_URL is not set');
  process.exit(1);
}
const mediaDir = process.env.TANOOR_MEDIA_DIR?.trim() || '/data/media';

const { db, pool } = createDb(url);
const deps: MediaDeps = { db, storage: new LocalStorage(mediaDir) };
const boss = new PgBoss(url);
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));

try {
  await boss.start();
  await boss.createQueue(MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE);
  await boss.createQueue(MEDIA_SWEEP_JOB);
  // Image encoding is CPU-bound: two at a time per worker (ARCH §8.7).
  await boss.work(
    MEDIA_VARIANTS_JOB,
    { localConcurrency: 2, includeMetadata: true },
    async ([job]: JobWithMetadata<MediaVariantsPayload>[]) => {
      if (job) await makeVariants(deps, job.data.assetId, job.retryCount >= job.retryLimit);
    },
  );
  await boss.work(MEDIA_SWEEP_JOB, async () => {
    await sweepMedia(deps);
  });
  await boss.schedule(MEDIA_SWEEP_JOB, '17 3 * * *');
} catch (err) {
  log.error('worker failed to start', errorFields(err));
  process.exit(1);
}
log.info('worker started', { mediaDir });

async function stop(): Promise<void> {
  await boss.stop();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
