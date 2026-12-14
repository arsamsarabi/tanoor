import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { storageKey } from '@tanoor/core/media';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { LocalStorage, normalise, PIPELINE_VERSION } from '@tanoor/media';
import sharp from 'sharp';
import { sweepMedia } from './media-sweep';
import { type MediaDeps, makeVariants, UNREADABLE_PHOTO } from './media-variants';

describe.skipIf(!testDatabaseUrl)('media jobs', () => {
  let t: FreshDb;
  let root: string;
  let deps: MediaDeps;
  beforeAll(async () => {
    t = await freshDb();
    root = await mkdtemp(join(tmpdir(), 'tanoor-worker-'));
    deps = { db: t.db, storage: new LocalStorage(root) };
    await t.pool.query("insert into users (id, name, email) values ('ann', 'ann', 'ann@example.com')");
  });
  afterAll(async () => {
    await t.drop();
    await rm(root, { recursive: true, force: true });
  });

  /** An uploaded asset as the API leaves it: pending, with its original stored. */
  async function uploaded(bytes?: Uint8Array): Promise<string> {
    const id = crypto.randomUUID();
    const photo =
      bytes ??
      (
        await normalise(
          await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#a63' } })
            .jpeg()
            .toBuffer(),
        )
      ).data;
    await repo.insertAsset(t.db, { id, ownerUserId: 'ann', width: 2000, height: 1500 });
    const key = storageKey(id, 'original', PIPELINE_VERSION);
    await deps.storage.put(key, photo);
    await repo.upsertVariant(t.db, {
      assetId: id,
      kind: 'original',
      storageKey: key,
      width: 2000,
      height: 1500,
      bytes: photo.length,
      pipelineVersion: PIPELINE_VERSION,
    });
    return id;
  }

  test('a pending asset becomes ready with both variants stored and recorded', async () => {
    const id = await uploaded();
    await makeVariants(deps, id, false);
    expect((await repo.findAsset(t.db, id))?.state).toBe('ready');
    for (const [kind, width] of [
      ['thumb', 480],
      ['display', 1600],
    ] as const) {
      const v = await repo.findVariant(t.db, id, kind);
      expect(v).toMatchObject({ width, storageKey: storageKey(id, kind, PIPELINE_VERSION) });
      const file = await deps.storage.get(v?.storageKey ?? '');
      expect(file?.length).toBe(v?.bytes);
    }
  });

  test('running it twice changes nothing', async () => {
    const id = await uploaded();
    await makeVariants(deps, id, false);
    const before = await repo.findVariant(t.db, id, 'display');
    await makeVariants(deps, id, false);
    expect(await repo.findVariant(t.db, id, 'display')).toEqual(before);
    const { rows } = await t.pool.query('select count(*)::int as n from media_variants where asset_id = $1', [id]);
    expect(rows[0].n).toBe(3);
  });

  test('a corrupt original fails the asset with a reason, without throwing', async () => {
    const id = await uploaded(new Uint8Array([1, 2, 3, 4]));
    await makeVariants(deps, id, false);
    expect(await repo.findAsset(t.db, id)).toMatchObject({ state: 'failed', failure: UNREADABLE_PHOTO });
  });

  test('a missing asset is a no-op', async () => {
    await makeVariants(deps, crypto.randomUUID(), false);
  });

  test('a transient error is retried, and fails the asset only on the last attempt', async () => {
    const id = await uploaded();
    const broken: MediaDeps = {
      ...deps,
      storage: {
        ...deps.storage,
        get: deps.storage.get.bind(deps.storage),
        put: () => Promise.reject(new Error('disk full')),
        delete: deps.storage.delete.bind(deps.storage),
      },
    };
    await expect(makeVariants(broken, id, false)).rejects.toThrow('disk full');
    expect((await repo.findAsset(t.db, id))?.state).toBe('processing');
    await makeVariants(broken, id, true);
    expect((await repo.findAsset(t.db, id))?.state).toBe('failed');
  });

  test('the sweep deletes old unattached assets and their files, and leaves attached ones', async () => {
    const [old, attached, avatar, household] = [await uploaded(), await uploaded(), await uploaded(), await uploaded()];
    await t.pool.query('insert into households (id, name, image) values ($1, $2, $3)', [
      crypto.randomUUID(),
      'Home',
      household,
    ]);
    await t.pool.query("update users set image = $1 where id = 'ann'", [avatar]);
    const recipe = crypto.randomUUID();
    await t.pool.query(
      `insert into recipes (id, owner_user_id, name, recipe_ingredient, recipe_instructions, suitable_for_diet,
         allergens, additional_property) values ($1, 'ann', 'Soup', '[]', '[]', '{}', '{}', '[]')`,
      [recipe],
    );
    await repo.attachAssets(t.db, recipe, 'ann', [attached]);
    await t.pool.query("update media_assets set date_created = now() - interval '2 days' where id = any($1)", [
      [old, attached, avatar, household],
    ]);
    await sweepMedia(deps);
    expect(await repo.findAsset(t.db, avatar)).toBeDefined();
    expect(await repo.findAsset(t.db, household)).toBeDefined();
    expect(await repo.findAsset(t.db, old)).toBeUndefined();
    expect(await deps.storage.get(storageKey(old, 'original', PIPELINE_VERSION))).toBeNull();
    expect((await repo.findAsset(t.db, attached))?.recipeId).toBe(recipe);
    expect(await deps.storage.get(storageKey(attached, 'original', PIPELINE_VERSION))).not.toBeNull();
  });
});
