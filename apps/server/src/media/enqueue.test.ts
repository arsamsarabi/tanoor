// The production enqueue path: pg-boss sends through rawSql on the upload's transaction.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE } from '@tanoor/core/media';
import { rawSql } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { PgBoss } from 'pg-boss';

describe.skipIf(!testDatabaseUrl)('transactional enqueue', () => {
  let t: FreshDb;
  let boss: PgBoss;
  beforeAll(async () => {
    t = await freshDb();
    boss = new PgBoss({ connectionString: t.url, supervise: false, schedule: false });
    await boss.start();
    await boss.createQueue(MEDIA_VARIANTS_JOB, MEDIA_VARIANTS_QUEUE);
  });
  afterAll(async () => {
    await boss.stop({ graceful: false });
    await t.drop();
  });

  const queued = async (assetId: string): Promise<number> =>
    (
      await t.pool.query("select count(*)::int as n from pgboss.job where name = $1 and data->>'assetId' = $2", [
        MEDIA_VARIANTS_JOB,
        assetId,
      ])
    ).rows[0].n;

  test('a job sent in a transaction commits with it, and rolls back with it', async () => {
    const [kept, dropped] = [crypto.randomUUID(), crypto.randomUUID()];
    await t.db.transaction(async (tx) => {
      await boss.send(MEDIA_VARIANTS_JOB, { assetId: kept }, { db: rawSql(tx) });
    });
    await t.db
      .transaction(async (tx) => {
        await boss.send(MEDIA_VARIANTS_JOB, { assetId: dropped }, { db: rawSql(tx) });
        throw new Error('rollback');
      })
      .catch(() => {});
    expect(await queued(kept)).toBe(1);
    expect(await queued(dropped)).toBe(0);
  });
});
