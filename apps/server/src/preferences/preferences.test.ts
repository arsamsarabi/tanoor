import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi } from '@/testing';

describe.skipIf(!testDatabaseUrl)('preferences API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const read = async (cookie: string): Promise<unknown> => (await api.call('GET', '/me/preferences', cookie)).json();

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('preferences start empty', async () => {
    expect(await read(ann)).toEqual({ suitableForDiet: [], allergens: [] });
  });

  test('they save in the recipe vocabulary and belong to one user', async () => {
    const saved = { suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'], allergens: ['peanuts'] };
    const res = await api.call('PUT', '/me/preferences', ann, saved);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(saved);
    expect(await read(ann)).toEqual(saved);
    expect(await read(bob)).toEqual({ suitableForDiet: [], allergens: [] });
  });

  test('words outside the vocabulary and unknown keys are refused', async () => {
    for (const body of [
      { suitableForDiet: ['LowSaltDiet'], allergens: [] },
      { suitableForDiet: [], allergens: ['gluten'] },
      { suitableForDiet: [], allergens: [], userId: 'someone' },
    ]) {
      expect((await api.call('PUT', '/me/preferences', bob, body)).status).toBe(400);
    }
    expect(await read(bob)).toEqual({ suitableForDiet: [], allergens: [] });
  });

  test('signed-out callers are refused', async () => {
    expect((await api.call('GET', '/me/preferences')).status).toBe(401);
    expect((await api.call('PUT', '/me/preferences', '', { suitableForDiet: [], allergens: [] })).status).toBe(401);
  });
});
