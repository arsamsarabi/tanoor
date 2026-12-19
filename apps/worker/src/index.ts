// The job worker: pg-boss consumers. Runs as its own process and container (same image as the API).
import { RECIPE_IMPORT_JOB, RECIPE_IMPORT_QUEUE, type RecipeImportPayload } from '@tanoor/core/import';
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
import { createMailer } from '../../server/src/email/mailer';
import { sweepMedia } from './jobs/media-sweep';
import { type MediaDeps, makeVariants } from './jobs/media-variants';
import { type ReminderDeps, sendPantryReminders } from './jobs/pantry-reminders';
import { type ImportDeps, importRecipe } from './jobs/recipe-import';

const url: string | undefined = process.env.DATABASE_URL;
if (!url) {
  log.error('DATABASE_URL is not set');
  process.exit(1);
}
const mediaDir = process.env.TANOOR_MEDIA_DIR?.trim() || '/data/media';

const { db, pool } = createDb(url);
const deps: MediaDeps = { db, storage: new LocalStorage(mediaDir) };
// The end-to-end tests' fixture server only (see deploy/docker/compose.e2e.yaml). Leave unset.
const importDeps: ImportDeps = { db, testHost: process.env.TANOOR_IMPORT_TEST_HOST || undefined };
if (importDeps.testHost) log.warn('imports may reach a private test host', { testHost: importDeps.testHost });
// The same two settings as the API's, so the digest goes out through the same server.
const smtpUrl = process.env.TANOOR_SMTP_URL?.trim();
const smtp: { url: string; from: string } | undefined = smtpUrl
  ? { url: smtpUrl, from: process.env.TANOOR_MAIL_FROM?.trim() ?? '' }
  : undefined;
const reminderDeps: ReminderDeps = {
  db,
  sendMail: smtp?.from ? createMailer(smtp) : undefined,
  appUrl: process.env.TANOOR_URL?.trim() || 'http://localhost:3000',
};
const PANTRY_REMINDERS_JOB = 'pantry-reminders';
const boss = new PgBoss(url);
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));

try {
  await boss.start();
  await boss.createQueue(MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE);
  await boss.createQueue(MEDIA_SWEEP_JOB);
  await boss.createQueue(RECIPE_IMPORT_JOB, RECIPE_IMPORT_QUEUE);
  await boss.createQueue(PANTRY_REMINDERS_JOB);
  await boss.work(
    RECIPE_IMPORT_JOB,
    { localConcurrency: 2, includeMetadata: true },
    async ([job]: JobWithMetadata<RecipeImportPayload>[]) => {
      if (job) await importRecipe(importDeps, job.data.importId, job.retryCount >= job.retryLimit);
    },
  );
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
  await boss.work(PANTRY_REMINDERS_JOB, async () => {
    await sendPantryReminders(reminderDeps);
  });
  await boss.schedule(PANTRY_REMINDERS_JOB, '0 7 * * *');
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
