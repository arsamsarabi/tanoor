import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Recipe {
  id: string;
  version: number;
  [k: string]: unknown;
}

describe.skipIf(!testDatabaseUrl)('recipe version restore API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const create = async (over: Record<string, unknown> = {}): Promise<Recipe> =>
    (await (await api.call('POST', '/recipes', ann, recipeBody(over))).json()) as Recipe;
  const get = async (id: string): Promise<Recipe> =>
    (await (await api.call('GET', `/recipes/${id}`, ann)).json()) as Recipe;
  const edit = async (r: Recipe, over: Record<string, unknown>): Promise<Recipe> => {
    const body: Record<string, unknown> = { version: r.version };
    for (const k of Object.keys(recipeBody())) body[k] = r[k];
    const res = await api.call('PUT', `/recipes/${r.id}`, ann, { ...body, ...over });
    expect(res.status).toBe(200);
    return (await res.json()) as Recipe;
  };
  const restore = (r: Recipe, version: number, cookie = ann, currentVersion = r.version): Promise<Response> =>
    api.call('POST', `/recipes/${r.id}/versions/${version}/restore`, cookie, { currentVersion });
  /**
   * Stores a version by hand, as an older Tanoor (or a restored backup) may have left it. History is
   * append-only, so it takes a number far above the live one instead of replacing version 1.
   */
  const OLD = 100;
  const storeOld = async (r: Recipe, snapshot: unknown): Promise<void> => {
    await repo.insertVersion(t.db, {
      id: crypto.randomUUID(),
      recipeId: r.id,
      version: OLD,
      snapshot: snapshot as repo.VersionRow['snapshot'],
      changedFields: [],
      editorUserId: null,
    });
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('writes the old document to the live recipe as a new version and keeps every older one', async () => {
    const first = await create({ totalTime: 'PT45M' });
    const second = await edit(first, {
      name: 'Pea soup',
      totalTime: 'PT2H',
      recipeIngredient: [
        {
          name: null,
          items: [
            {
              id: crypto.randomUUID(),
              name: 'split peas',
              quantity: null,
              unitText: null,
              preparation: null,
              optional: false,
              alternatives: [],
            },
          ],
        },
      ],
    });
    const before = await repo.listVersions(t.db, first.id);

    const res = await restore(second, 1);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'Lentil soup', totalTime: 'PT45M', version: 3 });

    const row = await repo.findRecipe(t.db, first.id);
    expect(row).toMatchObject({ totalMinutes: 45, version: 3 });
    expect(row?.ingredientText).toContain('red lentils');
    expect(row?.ingredientText).not.toContain('split peas');
    const after = await repo.listVersions(t.db, first.id);
    expect(after.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(after.slice(1)).toEqual(before);
    expect(after[0]?.changedFields).toEqual(['name', 'recipeIngredient', 'totalTime']);
  });

  test('restoring what is already live writes nothing', async () => {
    const r = await create();
    expect(await (await restore(r, 1)).json()).toMatchObject({ version: 1 });
    expect((await repo.listVersions(t.db, r.id)).length).toBe(1);
  });

  test('a stale current version is 409; another cook and a missing version are 404', async () => {
    const first = await create();
    const second = await edit(first, { name: 'Renamed' });
    expect((await restore(second, 1, ann, 1)).status).toBe(409);
    expect((await restore(second, 1, bob)).status).toBe(404);
    expect((await restore(second, 1, '')).status).toBe(401);
    expect((await restore(second, 9)).status).toBe(404);
    expect((await get(first.id)).name).toBe('Renamed');
    expect((await repo.listVersions(t.db, first.id)).length).toBe(2);
  });

  test('a version-1 snapshot without photo fields, with an empty group, restores', async () => {
    const r = await create();
    // Written out, not built from recipeBody(): a field added to RecipeInput without a default in
    // snapshot.ts must fail here, as it would for every version already stored.
    await storeOld(r, {
      schemaVersion: 1,
      document: {
        name: 'From before photos',
        description: null,
        image: null,
        recipeIngredient: [],
        recipeInstructions: [
          { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Stir.' }] },
          { name: null, itemListElement: [] },
        ],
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
      },
    });
    const res = await restore(r, OLD);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      name: 'From before photos',
      gallery: [],
      recipeInstructions: [{ name: null, itemListElement: [{ text: 'Stir.', image: null }] }],
      version: 2,
    });
  });

  test('a snapshot that no longer parses is 400 and changes nothing', async () => {
    const r = await create();
    await storeOld(r, {
      schemaVersion: 2,
      document: { name: 'Broken', recipeIngredient: [null], recipeInstructions: ['x'] },
    });
    expect((await restore(r, OLD)).status).toBe(400);
    expect((await get(r.id)).name).toBe('Lentil soup');
  });

  test('a photo that is gone is left out and the others stay', async () => {
    const kept = await api.readyPhoto(ann);
    const r = await create({ image: kept });
    // A version naming a photo this instance no longer has (swept, or lost with a backup).
    await storeOld(r, {
      schemaVersion: 2,
      document: recipeBody({ image: kept, gallery: [crypto.randomUUID()], name: 'Old' }),
    });

    const res = await restore(r, OLD);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'Old', image: kept, gallery: [], version: 2 });
  });

  test("another recipe's photo and another cook's photo are not brought back", async () => {
    const elsewhere = await api.readyPhoto(ann);
    await create({ image: elsewhere });
    const bobs = await api.readyPhoto(bob);
    const r = await create();
    await storeOld(r, {
      schemaVersion: 2,
      document: recipeBody({ image: elsewhere, gallery: [bobs], name: 'Borrowed' }),
    });

    const res = await restore(r, OLD);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'Borrowed', image: null, gallery: [] });
    expect((await repo.findAsset(t.db, elsewhere))?.recipeId).not.toBe(r.id);
    expect((await repo.findAsset(t.db, bobs))?.recipeId).toBeNull();
  });

  test('a shared recipe keeps a cover: a version without a usable one is refused and nothing changes', async () => {
    const first = await create();
    const second = await edit(first, { image: await api.readyPhoto(ann), name: 'With cover' });
    const shared = await api.call('PUT', `/recipes/${first.id}/visibility`, ann, { visibility: 'public' });
    expect(shared.status).toBe(200);

    expect((await restore(second, 1)).status).toBe(400);
    expect(await get(first.id)).toMatchObject({ name: 'With cover', version: 2, visibility: 'public' });
  });
});
