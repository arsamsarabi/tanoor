// Entry point: validates config, migrates, then serves the API and auth (and the built web app in production).
import { RECIPE_IMPORT_JOB, RECIPE_IMPORT_QUEUE, type RecipeImportPayload } from '@tanoor/core/import';
import { errorFields, log } from '@tanoor/core/log';
import { MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE, type MediaVariantsPayload } from '@tanoor/core/media';
import { createDb, type Executor, ping, rawSql, repo, runMigrations } from '@tanoor/db';
import { LocalStorage } from '@tanoor/media';
import { PgBoss } from 'pg-boss';
import { anthropicProvider, createAiImporter } from './ai-import';
import { createAuth } from './auth';
import { enabledProviders } from './auth/social';
import { MAX_RESTORE_BYTES } from './backup';
import { loadConfig } from './config';
import { createMailer } from './email';
import { createApp } from './http';
import { createSetupGate } from './instance';

const config = loadConfig();
const { db, pool } = createDb(config.DATABASE_URL);
await runMigrations(db);

// The API only enqueues: the worker runs the jobs, maintenance and schedules.
const boss = new PgBoss({ connectionString: config.DATABASE_URL, supervise: false, schedule: false });
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));
await boss.start();
await boss.createQueue(MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE);
await boss.createQueue(RECIPE_IMPORT_JOB, RECIPE_IMPORT_QUEUE);

const setupGate = createSetupGate({
  fixed: config.TANOOR_SETUP_CODE,
  announce: (code: string): void => log.info('setup code for the first account', { code }),
  onLock: (): void => log.warn('too many wrong setup codes: restart Tanoor to get a new one'),
});
const sendMail = config.smtp ? createMailer(config.smtp) : undefined;
const storage = new LocalStorage(config.TANOOR_MEDIA_DIR);
const auth = createAuth(db, {
  secret: config.BETTER_AUTH_SECRET,
  baseURL: config.TANOOR_URL,
  setupGate,
  sendMail,
  requireEmailVerification: config.requireEmailVerification,
  turnstileSecretKey: config.turnstile?.secretKey,
  passkeys: config.passkeys,
  socialProviders: config.oauth,
  deleteFiles: async (keys: readonly string[]): Promise<void> => {
    let failed = 0;
    for (const key of keys) await storage.delete(key).catch(() => failed++);
    if (failed) log.warn('photo files of a deleted account were left behind', { failed });
  },
});
// Show the code at start while the instance has no admin, so the operator finds it in the log.
if ((await repo.countUsers(db)) === 0) setupGate.current();

const aiImport = config.ai
  ? createAiImporter(
      { complete: anthropicProvider(config.ai), userDaily: config.ai.userDaily, daily: config.ai.daily },
      db,
    )
  : undefined;

const app = createApp({
  ping: () => ping(db),
  webDir: config.TANOOR_WEB_DIR,
  db,
  auth,
  appUrl: config.TANOOR_URL,
  sendMail,
  requireEmailVerification: config.requireEmailVerification,
  trustedProxy: config.trustedProxy,
  viewCounts: { enabled: config.viewCounts, secret: config.BETTER_AUTH_SECRET },
  captchaSiteKey: config.turnstile?.siteKey,
  passkeys: config.passkeys,
  socialProviders: enabledProviders(config.oauth),
  softLimits: config.softLimits,
  rateLimit: { ...config.rateLimit, sessionSecret: config.BETTER_AUTH_SECRET },
  apiTokens: config.apiTokens,
  mcpEnabled: config.mcp,
  aiImport,
  enqueueImport: async (tx: Executor, importId: string): Promise<void> => {
    const payload: RecipeImportPayload = { importId };
    await boss.send(RECIPE_IMPORT_JOB, payload, { db: rawSql(tx) });
  },
  media: {
    storage,
    enqueueVariants: async (tx: Executor, assetId: string): Promise<void> => {
      const payload: MediaVariantsPayload = { assetId };
      await boss.send(MEDIA_VARIANTS_JOB, payload, { db: rawSql(tx) });
    },
  },
});
// Bun's defaults (128 MiB bodies, 10 s idle) would cut a large restore or a slow backup download; routes
// with their own limits (JSON writes, photo uploads) still enforce them.
const server = Bun.serve({
  port: config.PORT,
  fetch: app.fetch,
  maxRequestBodySize: MAX_RESTORE_BYTES + 1024 * 1024,
  idleTimeout: 255,
});
log.info('api listening', { port: server.port, email: Boolean(sendMail) });

async function stop(): Promise<void> {
  log.info('api stopping');
  await server.stop();
  await boss.stop();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
