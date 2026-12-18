import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

type Social = {
  following: { handle: string; name: string }[];
  followerCount: number;
  followers: { id: string; name: string }[];
  blocked: { id: string; name: string }[];
};

describe.skipIf(!testDatabaseUrl)('following cooks and Followers recipes', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // the cook, with a public page
  let bob = ''; // follows Ann
  let cy = ''; // signed in, follows nobody
  let eve = ''; // a cook whose page is off
  let recipe = '';

  const social = async (cookie: string): Promise<Social> => (await api.call('GET', '/social', cookie)).json() as never;
  const follow = (cookie: string, handle: string): Promise<Response> =>
    api.call('POST', '/social/follows', cookie, { handle });
  const status = async (path: string, cookie: string): Promise<number> => (await api.call('GET', path, cookie)).status;
  const names = async (path: string, cookie: string): Promise<string[]> =>
    ((await (await api.call('GET', path, cookie)).json()) as { items: { name: string }[] }).items.map((i) => i.name);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    eve = await api.signUp('Eve');
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: true, reportButton: true });
    for (const [cookie, handle] of [
      [ann, 'ann'],
      [eve, 'eve'],
    ] as const) {
      expect((await api.call('PATCH', '/me/profile', cookie, { handle })).status).toBe(200);
    }
    expect((await api.call('PATCH', '/me/profile', ann, { profilePublic: true })).status).toBe(200);
    const res = await api.call('POST', '/recipes', ann, recipeBody({ name: 'Ann followers stew' }));
    recipe = ((await res.json()) as { id: string }).id;
    expect((await api.call('PUT', `/recipes/${recipe}/visibility`, ann, { visibility: 'followers' })).status).toBe(200);
  });
  afterAll(() => t.drop());

  test('with social off, following is refused and a Followers recipe is for its owner alone', async () => {
    expect((await follow(bob, 'ann')).status).toBe(403);
    expect((await api.call('POST', '/social/blocks', bob, { handle: 'ann' })).status).toBe(403);
    // A follow made while social was on stops counting while it is off.
    await repo.updateInstanceSettings(t.db, { social: true });
    expect((await follow(bob, 'ann')).status).toBe(204);
    expect(await status(`/recipes/${recipe}`, bob)).toBe(200);
    await repo.updateInstanceSettings(t.db, { social: false });
    expect([await status(`/recipes/${recipe}`, bob), await status(`/recipes/${recipe}`, ann)]).toEqual([404, 200]);
    await repo.updateInstanceSettings(t.db, { social: true });
    expect(await status(`/recipes/${recipe}`, bob)).toBe(200);
  });

  test('a signed-out visitor cannot follow; nobody follows themself, a missing cook or one whose page is off', async () => {
    expect((await follow('', 'ann')).status).toBe(401);
    expect((await follow(ann, 'ann')).status).toBe(400);
    expect((await follow(bob, 'nobody')).status).toBe(404);
    expect((await follow(bob, 'eve')).status).toBe(404); // a handle, but the page is off
  });

  test('following is idempotent and lists both ways', async () => {
    expect((await follow(bob, 'ann')).status).toBe(204);
    expect((await follow(bob, 'ann')).status).toBe(204);
    expect((await social(bob)).following).toEqual([{ handle: 'ann', name: 'Ann' }]);
    const mine = await social(ann);
    expect([mine.followerCount, mine.followers.map((f) => f.name)]).toEqual([1, ['Bob']]);
    const page = (await (await api.call('GET', '/profiles/ann', bob)).json()) as { viewer: unknown };
    expect(page.viewer).toEqual({ self: false, following: true, blocked: false });
    const own = (await (await api.call('GET', '/profiles/ann', ann)).json()) as { viewer: unknown };
    expect(own.viewer).toMatchObject({ self: true });
    expect(((await (await api.call('GET', '/profiles/ann', '')).json()) as { viewer: unknown }).viewer).toBeNull();
  });

  test('only the owner and followers read a Followers recipe: page, photo-less preview, report, Explore', async () => {
    expect([await status(`/recipes/${recipe}`, ann), await status(`/recipes/${recipe}`, bob)]).toEqual([200, 200]);
    expect([await status(`/recipes/${recipe}`, cy), await status(`/recipes/${recipe}`, '')]).toEqual([404, 404]);
    // Never in Explore, even for a follower.
    for (const cookie of [ann, bob, cy, ''])
      expect(await names('/explore', cookie)).not.toContain('Ann followers stew');
    // Reporting follows the read rule: a follower may, a stranger gets a 404 that hides the recipe.
    expect((await api.call('POST', `/recipes/${recipe}/report`, bob, { reason: 'spam', note: 'ads' })).status).toBe(
      204,
    );
    expect((await api.call('POST', `/recipes/${recipe}/report`, cy, { reason: 'spam', note: 'ads' })).status).toBe(404);
  });

  test('the photo of a Followers recipe opens for followers, not strangers or visitors, and is never cached publicly', async () => {
    const cover = await api.readyPhoto(ann);
    const res = await api.call('POST', '/recipes', ann, recipeBody({ name: 'Ann photo stew', image: cover }));
    const { id } = (await res.json()) as { id: string };
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'followers' });
    const photo = (cookie: string): Promise<Response> => api.call('GET', `/media/${cover}/thumb`, cookie);
    expect([(await photo(ann)).status, (await photo(bob)).status]).toEqual([200, 200]);
    expect([(await photo(cy)).status, (await photo('')).status]).toEqual([404, 404]);
    expect((await photo(bob)).headers.get('cache-control')).toStartWith('private');
  });

  test("the cook's page lists Followers recipes for followers only", async () => {
    expect((await names('/profiles/ann/recipes', bob)).sort()).toEqual(['Ann followers stew', 'Ann photo stew']);
    for (const cookie of [cy, '', eve]) expect(await names('/profiles/ann/recipes', cookie)).toEqual([]);
    expect(await names('/profiles/ann/recipes', ann)).toEqual([]); // the owner reads their own in the library
  });

  test('a favourite of a Followers recipe leaves the library when the follow ends', async () => {
    expect((await api.call('PUT', `/recipes/${recipe}/favourite`, bob)).status).toBe(204);
    expect(await names('/recipes?favourite=true', bob)).toEqual(['Ann followers stew']);
    expect((await api.call('DELETE', '/social/follows/ann', bob)).status).toBe(204);
    expect(await names('/recipes?favourite=true', bob)).toEqual([]);
    expect(await status(`/recipes/${recipe}`, bob)).toBe(404);
  });

  test('a block ends follows both ways and stops new ones, quietly', async () => {
    expect((await follow(bob, 'ann')).status).toBe(204);
    const bobId = (await social(ann)).followers.find((f) => f.name === 'Bob')?.id ?? '';
    expect((await api.call('POST', '/social/blocks', ann, { userId: bobId })).status).toBe(204);
    expect((await social(bob)).following).toEqual([]);
    expect(await status(`/recipes/${recipe}`, bob)).toBe(404);
    expect((await social(ann)).blocked).toEqual([{ id: bobId, name: 'Bob' }]);
    // Bob tries again: a 204 that changes nothing, so the block isn't revealed.
    expect((await follow(bob, 'ann')).status).toBe(204);
    expect((await social(bob)).following).toEqual([]);
    // Ann can't follow Bob either while she blocks him (he has no page to follow anyway).
    expect((await api.call('PATCH', '/me/profile', bob, { handle: 'bob', profilePublic: true })).status).toBe(200);
    expect((await follow(ann, 'bob')).status).toBe(204);
    expect((await social(ann)).following).toEqual([]);
    expect((await api.call('DELETE', `/social/blocks/${bobId}`, ann)).status).toBe(204);
    expect((await follow(bob, 'ann')).status).toBe(204);
    expect(await status(`/recipes/${recipe}`, bob)).toBe(200);
  });

  test("a block needs exactly one of a handle or an id, and can't name yourself or nobody", async () => {
    expect((await api.call('POST', '/social/blocks', ann, {})).status).toBe(400);
    expect((await api.call('POST', '/social/blocks', ann, { handle: 'eve', userId: 'x' })).status).toBe(400);
    expect((await api.call('POST', '/social/blocks', ann, { userId: 'no-such-user' })).status).toBe(404);
    expect((await api.call('POST', '/social/blocks', ann, { handle: 'ann' })).status).toBe(400);
  });

  test('turning the page off ends the follows', async () => {
    expect((await social(ann)).followerCount).toBe(1);
    expect((await api.call('PATCH', '/me/profile', ann, { profilePublic: false })).status).toBe(200);
    expect((await social(ann)).followerCount).toBe(0);
    expect(await status(`/recipes/${recipe}`, bob)).toBe(404);
  });

  test('a flood of follows is refused', async () => {
    await api.call('PATCH', '/me/profile', ann, { profilePublic: true });
    const codes: number[] = [];
    for (let i = 0; i < 40; i++) codes.push((await api.call('DELETE', '/social/follows/ann', cy)).status);
    expect(codes).toContain(429);
  });

  test('deleting a cook deletes their follows and blocks', async () => {
    const dee = await api.signUp('Dee');
    await follow(dee, 'ann');
    const before = (await social(ann)).followerCount;
    expect(before).toBeGreaterThan(0);
    const res = await api.call('POST', '/auth/delete-user', dee, { password: 'correct horse battery' });
    expect(res.status).toBe(200);
    expect((await social(ann)).followerCount).toBe(before - 1);
  });
});
