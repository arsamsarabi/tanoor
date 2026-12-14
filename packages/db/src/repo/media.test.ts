import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import {
  attachAssets,
  deleteUnattached,
  findAsset,
  findVariant,
  insertAsset,
  listUnattachedBefore,
  setAssetState,
  upsertVariant,
} from './media';
import { deleteShoppingListItem, ensurePantry, insertShoppingListItem } from './shopping';

describe.skipIf(!testDatabaseUrl)('media repositories', () => {
  let t: FreshDb;
  beforeAll(async () => {
    t = await freshDb();
    for (const id of ['ann', 'bob', 'cat']) {
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [id, '@example.com']);
    }
  });
  afterAll(() => t.drop());

  const asset = async (owner = 'ann'): Promise<string> =>
    (await insertAsset(t.db, { id: crypto.randomUUID(), ownerUserId: owner, width: 10, height: 10 })).id;
  const recipe = async (owner = 'ann'): Promise<string> => {
    const id = crypto.randomUUID();
    await t.pool.query(
      `insert into recipes (id, owner_user_id, name, recipe_ingredient, recipe_instructions, suitable_for_diet,
         allergens, additional_property) values ($1, $2, 'Soup', '[]', '[]', '{}', '{}', '[]')`,
      [id, owner],
    );
    return id;
  };
  const age = (id: string, hours: number): Promise<unknown> =>
    t.pool.query(`update media_assets set date_created = now() - make_interval(hours => $2) where id = $1`, [
      id,
      hours,
    ]);

  test('a new asset is pending and moves through its states', async () => {
    const id = await asset();
    expect((await findAsset(t.db, id))?.state).toBe('pending');
    await setAssetState(t.db, id, 'failed', 'corrupt');
    expect(await findAsset(t.db, id)).toMatchObject({ state: 'failed', failure: 'corrupt' });
    await expect(t.pool.query("update media_assets set state = 'done' where id = $1", [id])).rejects.toThrow();
  });

  test('attach takes only the owner’s unattached assets, or ones already on this recipe', async () => {
    const [mine, again, theirs, elsewhere] = [await asset(), await asset(), await asset('bob'), await asset()];
    const [r1, r2] = [await recipe(), await recipe()];
    expect(await attachAssets(t.db, r2, 'ann', [elsewhere])).toEqual([elsewhere]);
    expect((await attachAssets(t.db, r1, 'ann', [mine, again, theirs, elsewhere])).sort()).toEqual(
      [mine, again].sort(),
    );
    expect((await attachAssets(t.db, r1, 'ann', [mine])).sort()).toEqual([mine]);
    expect((await findAsset(t.db, theirs))?.recipeId).toBeNull();
    expect((await findAsset(t.db, elsewhere))?.recipeId).toBe(r2);
  });

  test('deleting a recipe detaches its assets; deleting a user removes theirs', async () => {
    const [a, b] = [await asset(), await asset('cat')];
    const r = await recipe();
    await attachAssets(t.db, r, 'ann', [a]);
    await t.pool.query('delete from recipes where id = $1', [r]);
    expect((await findAsset(t.db, a))?.recipeId).toBeNull();
    await t.pool.query("delete from users where id = 'cat'");
    expect(await findAsset(t.db, b)).toBeUndefined();
  });

  test('variant upsert is idempotent', async () => {
    const id = await asset();
    const v = {
      assetId: id,
      kind: 'thumb',
      storageKey: `${id}/thumb-v1.webp`,
      width: 4,
      height: 3,
      bytes: 9,
      pipelineVersion: 1,
    } as const;
    await upsertVariant(t.db, v);
    await upsertVariant(t.db, { ...v, bytes: 12 });
    expect(await findVariant(t.db, id, 'thumb')).toEqual({ ...v, bytes: 12 });
    const { rows } = await t.pool.query('select count(*)::int as n from media_variants where asset_id = $1', [id]);
    expect(rows[0].n).toBe(1);
  });

  test('the sweep finds only old unattached assets, and never deletes one attached meanwhile', async () => {
    const [old, fresh, oldAttached] = [await asset(), await asset(), await asset()];
    await upsertVariant(t.db, {
      assetId: old,
      kind: 'original',
      storageKey: `${old}/original-v1.webp`,
      width: 1,
      height: 1,
      bytes: 1,
      pipelineVersion: 1,
    });
    await age(old, 30);
    await age(oldAttached, 30);
    const r = await recipe();
    await attachAssets(t.db, r, 'ann', [oldAttached]);
    const cutoff = new Date(Date.now() - 24 * 3600 * 1000);
    const found = await listUnattachedBefore(t.db, cutoff, 100);
    expect(found.find((f) => f.id === old)).toEqual({ id: old, storageKeys: [`${old}/original-v1.webp`] });
    expect(found.map((f) => f.id)).not.toContain(fresh);
    expect(found.map((f) => f.id)).not.toContain(oldAttached);
    // Attached between the listing and the delete: kept.
    await attachAssets(t.db, r, 'ann', [old]);
    expect(await deleteUnattached(t.db, [old])).toEqual([]);
    await t.pool.query('update media_assets set recipe_id = null where id = $1', [old]);
    expect(await deleteUnattached(t.db, [old])).toEqual([old]);
    expect(await findVariant(t.db, old, 'original')).toBeUndefined();
  });

  test('a photo only a pantry item names survives the sweep, and goes once the item does', async () => {
    const photo = await asset();
    await age(photo, 30);
    const list = await ensurePantry(t.db, 'ann');
    const item = await insertShoppingListItem(t.db, list, { name: 'jam', image: photo });
    const cutoff = new Date(Date.now() - 24 * 3600 * 1000);
    expect((await listUnattachedBefore(t.db, cutoff, 100)).map((f) => f.id)).not.toContain(photo);
    expect(await deleteUnattached(t.db, [photo])).toEqual([]);
    await deleteShoppingListItem(t.db, list, item.id);
    expect(await deleteUnattached(t.db, [photo])).toEqual([photo]);
  });
});
