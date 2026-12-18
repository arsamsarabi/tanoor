import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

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
    expect(await read(ann)).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
  });

  test('they save in the recipe vocabulary and belong to one user', async () => {
    const saved = { suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'], allergens: ['peanuts'], measurement: 'imperial' };
    const res = await api.call('PUT', '/me/preferences', ann, saved);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(saved);
    expect(await read(ann)).toEqual(saved);
    expect(await read(bob)).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
  });

  test('changing the unit system never touches a stored recipe', async () => {
    const { id } = (await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as { id: string };
    const before = await (await api.call('GET', `/recipes/${id}`, ann)).text();
    const prefs = { suitableForDiet: [], allergens: [], measurement: 'metric' };
    expect((await api.call('PUT', '/me/preferences', ann, prefs)).status).toBe(200);
    expect(await (await api.call('GET', `/recipes/${id}`, ann)).text()).toBe(before);
  });

  test('words outside the vocabulary and unknown keys are refused', async () => {
    for (const body of [
      { suitableForDiet: ['LowSaltDiet'], allergens: [], measurement: null },
      { suitableForDiet: [], allergens: ['gluten'], measurement: null },
      { suitableForDiet: [], allergens: [], measurement: 'cubits' },
      { suitableForDiet: [], allergens: [], measurement: null, userId: 'someone' },
    ]) {
      expect((await api.call('PUT', '/me/preferences', bob, body)).status).toBe(400);
    }
    expect(await read(bob)).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
  });

  test('the welcome starts undone, is set per account, and survives a preferences save', async () => {
    const done = async (cookie: string): Promise<unknown> => (await api.call('GET', '/me/onboarding', cookie)).json();
    expect(await done(ann)).toEqual({ done: false });
    expect((await api.call('PUT', '/me/onboarding', ann, { done: true })).status).toBe(200);
    await api.call('PUT', '/me/preferences', ann, { suitableForDiet: [], allergens: [], measurement: null });
    expect(await done(ann)).toEqual({ done: true });
    expect(await done(bob)).toEqual({ done: false });
    expect((await api.call('PUT', '/me/onboarding', bob, { done: true, userId: 'x' })).status).toBe(400);
    expect((await api.call('GET', '/me/onboarding')).status).toBe(401);
    expect((await api.call('PUT', '/me/onboarding', '', { done: true })).status).toBe(401);
  });

  test('a profile saves name, bio and photo for its own account only', async () => {
    const read = async (cookie: string): Promise<unknown> => (await api.call('GET', '/me/profile', cookie)).json();
    expect(await read(ann)).toEqual({ name: 'Ann', bio: '', image: null, handle: null, profilePublic: false });

    const res = await api.call('PATCH', '/me/profile', ann, { name: '  Ann B ', bio: 'Stews.' });
    expect(res.status).toBe(200);
    expect(await read(ann)).toEqual({ name: 'Ann B', bio: 'Stews.', image: null, handle: null, profilePublic: false });
    expect(await read(bob)).toEqual({ name: 'Bob', bio: '', image: null, handle: null, profilePublic: false });

    for (const body of [
      { name: '   ' },
      { name: 'x'.repeat(101) },
      { bio: 'x'.repeat(501) },
      { image: 'https://elsewhere.example/me.png' },
      { image: '00000000-0000-4000-8000-000000000000' },
      { role: 'admin' },
    ]) {
      expect((await api.call('PATCH', '/me/profile', bob, body)).status).toBe(400);
    }
    expect((await api.call('GET', '/me/profile')).status).toBe(401);
  });

  test('signed-out callers are refused', async () => {
    expect((await api.call('GET', '/me/preferences')).status).toBe(401);
    expect(
      (await api.call('PUT', '/me/preferences', '', { suitableForDiet: [], allergens: [], measurement: null })).status,
    ).toBe(401);
  });

  test('the Explore Show choice saves per person, apart from diets and allergens', async () => {
    const show = async (cookie: string): Promise<unknown> => (await api.call('GET', '/me/explore-show', cookie)).json();
    expect(await show(ann)).toEqual({ show: 'everyone' });
    const prefs = { suitableForDiet: ['VeganDiet'], allergens: [], measurement: null };
    expect((await api.call('PUT', '/me/preferences', ann, prefs)).status).toBe(200);
    expect((await api.call('PUT', '/me/explore-show', ann, { show: 'hearted' })).status).toBe(200);
    expect(await show(ann)).toEqual({ show: 'hearted' });
    expect(await read(ann)).toEqual(prefs);
    expect(await show(bob)).toEqual({ show: 'everyone' });
    // A person with no preferences row yet can save it, and saving it leaves diets empty.
    const cara = await api.signUp('Cara');
    expect((await api.call('PUT', '/me/explore-show', cara, { show: 'following' })).status).toBe(200);
    expect(await read(cara)).toEqual({ suitableForDiet: [], allergens: [], measurement: null });
    for (const body of [{ show: 'adaptations' }, { show: 'hearted', extra: 1 }]) {
      expect((await api.call('PUT', '/me/explore-show', ann, body)).status).toBe(400);
    }
    expect((await api.call('GET', '/me/explore-show')).status).toBe(401);
  });
});
