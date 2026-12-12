import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { changedFields, type RecipeDocument, toSnapshot } from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import { findPreferences, upsertPreferences } from './preferences';
import {
  deleteRecipe,
  findRecipe,
  insertRecipe,
  listRecipesByOwner,
  lockRecipe,
  type NewRecipe,
  updateRecipe,
} from './recipes';
import { findVersion, insertVersion, listVersions } from './versions';

const doc = (over: Partial<RecipeDocument> = {}): RecipeDocument => ({
  name: 'Soup',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [],
  recipeYield: null,
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
  ...over,
});

describe.skipIf(!testDatabaseUrl)('recipe repositories', () => {
  let t: FreshDb;
  beforeAll(async () => {
    t = await freshDb();
    for (const id of ['ann', 'bob']) {
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [id, '@example.com']);
    }
  });
  afterAll(() => t.drop());

  const add = (owner: string, d: RecipeDocument): Promise<{ id: string }> =>
    insertRecipe(t.db, { id: crypto.randomUUID(), ownerUserId: owner, ...d } satisfies NewRecipe);

  test('a stored version cannot be changed, but deleting the editor keeps it', async () => {
    const r = await add('ann', doc());
    const v = await insertVersion(t.db, {
      id: crypto.randomUUID(),
      recipeId: r.id,
      version: 1,
      snapshot: toSnapshot(doc()),
      changedFields: changedFields(doc({ name: 'Old' }), doc()),
      editorUserId: 'bob',
    });
    await expect(
      t.pool.query("update recipe_versions set changed_fields = '{}' where id = $1", [v.id]),
    ).rejects.toThrow(/cannot be updated/);
    await expect(
      t.pool.query("update recipe_versions set editor_user_id = 'ann' where id = $1", [v.id]),
    ).rejects.toThrow(/cannot be updated/);
    await t.pool.query("delete from users where id = 'bob'");
    expect((await listVersions(t.db, r.id))[0]).toMatchObject({ editorUserId: null, editorName: null });
    await t.pool.query("insert into users (id, name, email) values ('bob', 'bob', 'bob@example.com')");
  });

  test('versions list newest first with the editor, and one can be fetched', async () => {
    const r = await add('ann', doc());
    for (const n of [1, 2]) {
      await insertVersion(t.db, {
        id: crypto.randomUUID(),
        recipeId: r.id,
        version: n,
        snapshot: toSnapshot(doc()),
        changedFields: ['name'],
        editorUserId: 'ann',
      });
    }
    expect((await listVersions(t.db, r.id)).map((v) => [v.version, v.editorName])).toEqual([
      [2, 'ann'],
      [1, 'ann'],
    ]);
    expect((await findVersion(t.db, r.id, 1))?.snapshot.schemaVersion).toBe(2);
    expect(await findVersion(t.db, r.id, 3)).toBeUndefined();
    await expect(
      insertVersion(t.db, {
        id: crypto.randomUUID(),
        recipeId: r.id,
        version: 2,
        snapshot: toSnapshot(doc()),
        changedFields: [],
        editorUserId: 'ann',
      }),
    ).rejects.toThrow();
  });

  test('deleting a recipe removes its versions, and only the owner can delete', async () => {
    const r = await add('ann', doc());
    await insertVersion(t.db, {
      id: crypto.randomUUID(),
      recipeId: r.id,
      version: 1,
      snapshot: toSnapshot(doc()),
      changedFields: [],
      editorUserId: 'ann',
    });
    expect(await deleteRecipe(t.db, r.id, 'bob')).toBe(false);
    expect(await findRecipe(t.db, r.id)).toBeDefined();
    expect(await updateRecipe(t.db, r.id, 'bob', { name: 'Mine now' })).toBeUndefined();
    expect(await deleteRecipe(t.db, r.id, 'ann')).toBe(true);
    expect(await findRecipe(t.db, r.id)).toBeUndefined();
    expect(await listVersions(t.db, r.id)).toEqual([]);
  });

  test('the library holds only the owner recipes, filtered by diet and allergens', async () => {
    const vegan = await add('bob', doc({ name: 'Vegan', suitableForDiet: ['VeganDiet', 'VegetarianDiet'] }));
    const nutty = await add('bob', doc({ name: 'Nutty', allergens: ['peanuts'] }));
    await add('ann', doc({ name: 'Annes', suitableForDiet: ['VeganDiet'] }));
    const ids = async (f = {}): Promise<string[]> => (await listRecipesByOwner(t.db, 'bob', f)).map((r) => r.id);
    expect((await ids()).sort()).toEqual([vegan.id, nutty.id].sort());
    expect(await ids({ diet: ['VeganDiet', 'VegetarianDiet'] })).toEqual([vegan.id]);
    expect(await ids({ diet: ['HalalDiet'] })).toEqual([]);
    expect(await ids({ allergenFree: ['peanuts'] })).toEqual([vegan.id]);
    // Most recently changed first.
    await updateRecipe(t.db, vegan.id, 'bob', { dateModified: new Date(Date.now() + 1000) });
    expect((await ids())[0]).toBe(vegan.id);
  });

  test('words outside the vocabularies are refused by the database', async () => {
    await expect(add('ann', doc({ allergens: ['kale' as never] }))).rejects.toThrow();
    await expect(add('ann', doc({ suitableForDiet: ['LowFatDiet' as never] }))).rejects.toThrow();
  });

  test('lockRecipe holds the row until the transaction ends', async () => {
    const r = await add('ann', doc());
    let release = (): void => {};
    const held = new Promise<void>((res) => {
      release = res;
    });
    let locked = (): void => {};
    const gotLock = new Promise<void>((res) => {
      locked = res;
    });
    const first = t.db.transaction(async (tx) => {
      await lockRecipe(tx, r.id);
      locked();
      await held;
    });
    await gotLock;
    let second = false;
    const waiting = t.db.transaction(async (tx) => {
      await lockRecipe(tx, r.id);
      second = true;
    });
    await Bun.sleep(100);
    expect(second).toBe(false);
    release();
    await Promise.all([first, waiting]);
    expect(second).toBe(true);
  });

  test('preferences start empty and save per user', async () => {
    expect(await findPreferences(t.db, 'ann')).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
    await upsertPreferences(t.db, 'ann', { suitableForDiet: ['VeganDiet'], allergens: ['milk'], measurement: null });
    const saved = await upsertPreferences(t.db, 'ann', {
      suitableForDiet: ['HalalDiet'],
      allergens: [],
      measurement: null,
    });
    expect(saved).toEqual({ suitableForDiet: ['HalalDiet'], allergens: [], measurement: null });
    const imperial = await upsertPreferences(t.db, 'ann', {
      suitableForDiet: [],
      allergens: [],
      measurement: 'imperial',
    });
    expect(imperial.measurement).toBe('imperial');
    await expect(
      upsertPreferences(t.db, 'ann', { suitableForDiet: [], allergens: [], measurement: 'cubits' as never }),
    ).rejects.toThrow();
    expect(await findPreferences(t.db, 'bob')).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
    await expect(
      upsertPreferences(t.db, 'ann', { suitableForDiet: [], allergens: ['kale' as never], measurement: null }),
    ).rejects.toThrow();
  });
});
