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
    expect(rows[0].n).toBe(1);
  });

  test('the migration creates the settings row as the Personal preset, not yet onboarded', async () => {
    const { rows } = await t.pool.query('select * from instance_settings');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 1,
      instance_name: 'Tanoor',
      purpose: null,
      registration: 'single_user',
      explore_signed_out: false,
      default_visibility: 'private',
      report_button: false,
      features: { subscriptions: false },
    });
    await expect(t.pool.query('insert into instance_settings (id) values (2)')).rejects.toThrow(
      /instance_settings_single_row/,
    );
  });
});
