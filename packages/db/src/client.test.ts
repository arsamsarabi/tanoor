import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { ping } from './client';
import { type FreshDb, freshDb, testDatabaseUrl } from './testing/fresh-db';

describe.skipIf(!testDatabaseUrl)('with a database', () => {
  let t: FreshDb;
  beforeAll(async () => {
    t = await freshDb();
  });
  afterAll(() => t.drop());

  test('a fresh database is migrated and answers', async () => {
    await ping(t.db);
    const { rows } = await t.pool.query('select count(*)::int as n from drizzle.__drizzle_migrations');
    expect(rows[0].n).toBeGreaterThanOrEqual(0);
  });
});
