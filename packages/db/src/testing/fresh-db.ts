// Test helper: a fresh, migrated database per test file on the Postgres in TEST_DATABASE_URL.
// Without TEST_DATABASE_URL the integration tests are skipped.
import { Client, type Pool } from 'pg';
import { createDb, type Db, runMigrations } from '../client';

export const testDatabaseUrl: string | undefined = process.env.TEST_DATABASE_URL;

export interface FreshDb {
  readonly db: Db;
  readonly pool: Pool;
  readonly url: string;
  readonly drop: () => Promise<void>;
}

export async function freshDb(): Promise<FreshDb> {
  if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is not set');
  const name = `tanoor_test_${crypto.randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: testDatabaseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(testDatabaseUrl);
  url.pathname = `/${name}`;
  const { db, pool } = createDb(url.toString());
  // DROP … WITH (FORCE) terminates connections pool.end() hasn't closed yet (57P01); expected only then.
  let dropping = false;
  const onError = (err: Error & { code?: string }): void => {
    if (!(dropping && err.code === '57P01')) throw err;
  };
  pool.on('error', onError);
  pool.on('connect', (client) => client.on('error', onError));
  await runMigrations(db);
  return {
    db,
    pool,
    url: url.toString(),
    async drop(): Promise<void> {
      dropping = true;
      await pool.end();
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
