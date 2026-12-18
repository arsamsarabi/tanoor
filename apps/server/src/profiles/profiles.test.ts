import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

type Items = { items: { name: string }[] };

describe.skipIf(!testDatabaseUrl)('public profiles', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const save = (cookie: string, body: Record<string, unknown>): Promise<Response> =>
    api.call('PATCH', '/me/profile', cookie, body);
  const publish = async (cookie: string, name: string, visibility: string): Promise<void> => {
    const res = await api.call('POST', '/recipes', cookie, recipeBody({ name }));
    const { id } = (await res.json()) as { id: string };
    expect((await api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility })).status).toBe(200);
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: true });
  });
  afterAll(() => t.drop());

  test('a new account has no address and a page that is off', async () => {
    const res = await api.call('GET', '/me/profile', ann);
    expect(await res.json()).toMatchObject({ handle: null, profilePublic: false });
  });

  test('the page cannot be turned on without an address', async () => {
    expect((await save(ann, { profilePublic: true })).status).toBe(400);
  });

  test('an address is lowercased, checked for shape and reserved words', async () => {
    expect((await save(ann, { handle: '  Ann-Cooks ' })).status).toBe(200);
    expect(await (await api.call('GET', '/me/profile', ann)).json()).toMatchObject({ handle: 'ann-cooks' });
    for (const bad of ['ab', 'ann cooks', '-ann', 'admin', 'x'.repeat(31)]) {
      expect((await save(ann, { handle: bad })).status).toBe(400);
    }
  });

  test('two cooks cannot hold one address', async () => {
    expect((await save(bob, { handle: 'ann-cooks' })).status).toBe(409);
    expect((await save(bob, { handle: 'bob' })).status).toBe(200);
  });

  test('a page that is off, or an address nobody has, is a 404', async () => {
    expect((await api.call('GET', '/profiles/ann-cooks', '')).status).toBe(404);
    expect((await api.call('GET', '/profiles/nobody', '')).status).toBe(404);
    expect((await api.call('GET', '/profiles/ann-cooks/recipes', '')).status).toBe(404);
  });

  test('a page that is on shows the cook and only their Public recipes, to visitors too', async () => {
    await publish(ann, 'Ann public soup', 'public');
    await publish(ann, 'Ann unlisted soup', 'unlisted');
    await publish(ann, 'Ann private soup', 'private');
    await publish(bob, 'Bob public stew', 'public');
    expect((await save(ann, { profilePublic: true, bio: 'Soup, mostly.' })).status).toBe(200);

    const profile = await api.call('GET', '/profiles/ann-cooks', '');
    expect(profile.status).toBe(200);
    expect(await profile.json()).toEqual({
      handle: 'ann-cooks',
      name: 'Ann',
      bio: 'Soup, mostly.',
      image: null,
      viewer: null,
    });

    const list = (await (await api.call('GET', '/profiles/ann-cooks/recipes', '')).json()) as Items;
    expect(list.items.map((i) => i.name)).toEqual(['Ann public soup']);
  });

  test('the profile never carries an email address', async () => {
    const text = await (await api.call('GET', '/profiles/ann-cooks', '')).text();
    expect(text).not.toContain('@');
  });

  test('visitors are turned away when the instance keeps Explore for members', async () => {
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: false });
    expect((await api.call('GET', '/profiles/ann-cooks', '')).status).toBe(401);
    expect((await api.call('GET', '/profiles/ann-cooks', bob)).status).toBe(200);
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: true });
  });

  test('turning the page off hides it again', async () => {
    expect((await save(ann, { profilePublic: false })).status).toBe(200);
    expect((await api.call('GET', '/profiles/ann-cooks', '')).status).toBe(404);
  });
});
