import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { STALE } from './recipes-service';

interface Recipe {
  id: string;
  name: string;
  version: number;
  visibility: string;
  totalTime: string | null;
  isOwner: boolean;
  author: { name: string };
}

describe.skipIf(!testDatabaseUrl)('recipe API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const create = async (cookie: string, over: Record<string, unknown> = {}): Promise<Recipe> => {
    const res = await api.call('POST', '/recipes', cookie, recipeBody(over));
    expect(res.status).toBe(201);
    return (await res.json()) as Recipe;
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('a new recipe is Private, version 1, owned by its creator; the library works out its total time', async () => {
    const r = await create(ann);
    expect(r).toMatchObject({
      name: 'Lentil soup',
      visibility: 'private',
      version: 1,
      isOwner: true,
      author: { name: 'Ann' },
      totalTime: null,
      isBasedOn: null,
    });
    const { rows } = await t.pool.query('select owner_user_id from recipes where id = $1', [r.id]);
    const { rows: me } = await t.pool.query("select id from users where name = 'Ann'");
    expect(rows[0].owner_user_id).toBe(me[0].id);
    const library = ((await (await api.call('GET', '/recipes', ann)).json()) as { items: Recipe[] }).items;
    expect(library.find((x) => x.id === r.id)?.totalTime).toBe('PT30M');
  });

  test('a total time the author gives is kept', async () => {
    expect((await create(ann, { totalTime: 'P1D' })).totalTime).toBe('P1D');
  });

  test('the owner reads a Private recipe; others and signed-out visitors get 404', async () => {
    const r = await create(ann);
    expect((await api.call('GET', `/recipes/${r.id}`, ann)).status).toBe(200);
    expect((await api.call('GET', `/recipes/${r.id}`, bob)).status).toBe(404);
    expect((await api.call('GET', `/recipes/${r.id}`)).status).toBe(404);
  });

  test('only the owner edits or deletes: others 404, signed out 401, and nothing changes', async () => {
    const r = await create(ann);
    const edit = { ...recipeBody({ name: 'Taken' }), version: 1 };
    expect((await api.call('PUT', `/recipes/${r.id}`, bob, edit)).status).toBe(404);
    expect((await api.call('DELETE', `/recipes/${r.id}`, bob)).status).toBe(404);
    expect((await api.call('PUT', `/recipes/${r.id}`, '', edit)).status).toBe(401);
    expect((await api.call('DELETE', `/recipes/${r.id}`)).status).toBe(401);
    expect(((await (await api.call('GET', `/recipes/${r.id}`, ann)).json()) as Recipe).name).toBe('Lentil soup');
  });

  test('an edit from the current version saves; a stale one gets 409 and changes nothing', async () => {
    const r = await create(ann);
    const ok = await api.call('PUT', `/recipes/${r.id}`, ann, {
      ...recipeBody({ name: 'Red lentil soup' }),
      version: 1,
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ name: 'Red lentil soup', version: 2 });
    const stale = await api.call('PUT', `/recipes/${r.id}`, ann, { ...recipeBody({ name: 'Other' }), version: 1 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: STALE });
    expect(await (await api.call('GET', `/recipes/${r.id}`, ann)).json()).toMatchObject({
      name: 'Red lentil soup',
      version: 2,
    });
  });

  test('the library lists only my recipes, newest change first, and filters by diet and allergens', async () => {
    const cook = await api.signUp('Cy');
    const a = await create(cook, { name: 'A', suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'] });
    const b = await create(cook, { name: 'B', suitableForDiet: ['VeganDiet'], allergens: ['sesame'] });
    await create(bob, { name: 'Not mine' });
    // Editing A makes it the newest change.
    await api.call('PUT', `/recipes/${a.id}`, cook, {
      ...recipeBody({ name: 'A2', suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'] }),
      version: 1,
    });
    const names = async (q = ''): Promise<string[]> =>
      ((await (await api.call('GET', `/recipes${q}`, cook)).json()) as { items: Recipe[] }).items.map((x) => x.name);
    expect(await names()).toEqual(['A2', 'B']);
    expect(await names('?diet=VeganDiet&diet=GlutenFreeDiet')).toEqual(['A2']);
    expect(await names('?diet=VeganDiet&allergenFree=sesame')).toEqual(['A2']);
    expect(b.name).toBe('B');
    expect((await api.call('GET', '/recipes?diet=Paleo', cook)).status).toBe(400);
    expect((await api.call('GET', '/recipes')).status).toBe(401);
  });

  test('an invalid body is refused with 400', async () => {
    for (const body of [
      recipeBody({ name: '' }),
      recipeBody({ prepTime: '30 minutes' }),
      recipeBody({ suitableForDiet: ['LowSaltDiet'] }),
      recipeBody({ parentRecipeId: crypto.randomUUID() }),
      recipeBody({ image: 'cover' }),
      recipeBody({ gallery: Array.from({ length: 13 }, () => crypto.randomUUID()) }),
      recipeBody({ recipeIngredient: [{ name: null, items: [] }] }),
      recipeBody({ recipeInstructions: [{ name: null, itemListElement: [] }] }),
      recipeBody({ name: 'x'.repeat(201) }),
      recipeBody({ additionalProperty: Array.from({ length: 21 }, (_, i) => ({ name: `p${i}`, value: 'v' })) }),
    ]) {
      const res = await api.call('POST', '/recipes', ann, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
  });

  test('a repeated ingredient id is refused with 400', async () => {
    const id = crypto.randomUUID();
    const item = {
      id,
      name: 'salt',
      quantity: null,
      unitText: null,
      preparation: null,
      optional: false,
      alternatives: [],
    };
    const res = await api.call(
      'POST',
      '/recipes',
      ann,
      recipeBody({ recipeIngredient: [{ name: null, items: [item, item] }] }),
    );
    expect(res.status).toBe(400);
  });

  test('a deleted recipe is gone', async () => {
    const r = await create(ann);
    expect((await api.call('DELETE', `/recipes/${r.id}`, ann)).status).toBe(204);
    expect((await api.call('GET', `/recipes/${r.id}`, ann)).status).toBe(404);
    expect((await api.call('DELETE', `/recipes/${r.id}`, ann)).status).toBe(404);
  });

  test('a malformed id is a 400, not a database error', async () => {
    for (const [method, cookie] of [
      ['GET', ''],
      ['GET', ann],
      ['PUT', ann],
      ['DELETE', ann],
    ] as const) {
      const res = await api.call(
        method,
        '/recipes/not-a-uuid',
        cookie,
        method === 'PUT' ? { ...recipeBody(), version: 1 } : undefined,
      );
      expect(res.status).toBe(400);
    }
  });

  test('an unconfirmed account is refused while confirmation is required', async () => {
    const strict = recipeApi(t, { requireEmailVerification: true });
    const res = await strict.call('POST', '/recipes', bob, recipeBody());
    expect(res.status).toBe(403);
    expect((await strict.call('GET', '/recipes', bob)).status).toBe(403);
  });

  test('an oversized body gets 413 on every write route', async () => {
    const r = await create(ann);
    const big = { ...recipeBody({ notes: 'x'.repeat(300 * 1024) }), version: 1 };
    for (const [method, path] of [
      ['POST', '/recipes'],
      ['PUT', `/recipes/${r.id}`],
      ['PUT', `/recipes/${r.id}/visibility`],
      ['POST', `/recipes/${r.id}/adaptations`],
      ['PUT', '/me/preferences'],
    ] as const) {
      const res = await api.call(method, path, ann, big);
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
  });
});
