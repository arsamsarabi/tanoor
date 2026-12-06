// The job worker: pg-boss consumers (image variants from P1-E03). Runs as its own process and container.
import { errorFields, log } from '@tanoor/core/log';
import { PgBoss } from 'pg-boss';

const url: string | undefined = process.env.DATABASE_URL;
if (!url) {
  log.error('DATABASE_URL is not set');
  process.exit(1);
}

const boss = new PgBoss(url);
boss.on('error', (err) => log.error('pg-boss error', errorFields(err)));
try {
  await boss.start();
} catch (err) {
  log.error('worker failed to start', errorFields(err));
  process.exit(1);
}
log.info('worker started');

async function stop(): Promise<void> {
  await boss.stop();
  process.exit(0);
}
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
