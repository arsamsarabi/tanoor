import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { recordRecipeView, visitorKey } from './service';

const SECRET = 'test-secret-test-secret-test-secret-00';
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

describe.skipIf(!testDatabaseUrl)('counting views', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let seq = 0;

  const make = async (visibility: string, name = `Soup ${++seq}`): Promise<string> => {
    const res = await api.call('POST', '/recipes', ann, recipeBody({ name }));
    const { id } = (await res.json()) as { id: string };
    if (visibility !== 'private')
      expect((await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility })).status).toBe(200);
    return id;
  };
  /** What the web app's beacon sends, unless told otherwise. */
  const view = async (
    id: string,
    o: { cookie?: string; ip?: string; ua?: string; site?: string; purpose?: string } = {},
  ): Promise<Response> =>
    await api.app.request(`/api/views/recipes/${id}`, {
      method: 'POST',
      headers: {
        cookie: o.cookie ?? '',
        'x-forwarded-for': o.ip ?? '203.0.113.1',
        'user-agent': o.ua ?? CHROME,
        'sec-fetch-site': o.site ?? 'same-origin',
        ...(o.purpose ? { 'sec-purpose': o.purpose } : {}),
      },
    });
  const count = async (id: string): Promise<number | null> =>
    ((await (await api.call('GET', `/recipes/${id}`, ann)).json()) as { viewCount: number | null }).viewCount;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t, { trustedProxy: true, viewCounts: { enabled: true, secret: SECRET } });
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('a reader of a Public recipe counts once, and only its owner sees the number', async () => {
    const id = await make('public');
    expect((await view(id)).status).toBe(204);
    expect(await count(id)).toBe(1);
    const asBob = (await (await api.call('GET', `/recipes/${id}`, bob)).json()) as { viewCount: number | null };
    expect(asBob.viewCount).toBeNull();
    const visitor = (await (await api.call('GET', `/recipes/${id}`, '')).json()) as { viewCount: number | null };
    expect(visitor.viewCount).toBeNull();
  });

  test('an Unlisted recipe counts too', async () => {
    const id = await make('unlisted');
    await view(id);
    expect(await count(id)).toBe(1);
  });

  test('the same visitor is one view a day, however often they come back or race', async () => {
    const id = await make('public');
    await Promise.all([view(id), view(id), view(id), view(id), view(id)]);
    await view(id);
    expect(await count(id)).toBe(1);
  });

  test('another address counts, and a signed-in reader counts by account, not address', async () => {
    const id = await make('public');
    await view(id, { ip: '198.51.100.7' });
    await view(id, { ip: '198.51.100.8' });
    expect(await count(id)).toBe(2);
    await view(id, { cookie: bob, ip: '198.51.100.7' });
    await view(id, { cookie: bob, ip: '198.51.100.99' });
    expect(await count(id)).toBe(3);
  });

  test('the next day counts again', async () => {
    const id = await make('public');
    const req = {
      recipeId: id,
      viewerId: null,
      ip: '192.0.2.1',
      userAgent: CHROME,
      purpose: undefined,
      fetchSite: 'same-origin',
    };
    const day1 = new Date('2026-12-18T10:00:00Z');
    expect(await recordRecipeView(t.db, SECRET, req, day1, false)).toBe(true);
    expect(await recordRecipeView(t.db, SECRET, req, new Date('2026-12-18T23:59:00Z'), false)).toBe(false);
    expect(await recordRecipeView(t.db, SECRET, req, new Date('2026-12-19T00:01:00Z'), false)).toBe(true);
  });

  test('a stored visitor key holds no address and differs from one day to the next', () => {
    const a = visitorKey(SECRET, '2026-12-18', 'ip:192.0.2.1');
    expect(a).not.toContain('192.0.2.1');
    expect(a).not.toBe(visitorKey(SECRET, '2026-12-19', 'ip:192.0.2.1'));
    expect(a).not.toBe(visitorKey('another-secret-another-secret-0000', '2026-12-18', 'ip:192.0.2.1'));
  });

  test('never counted: the owner, a Private recipe, a hidden one', async () => {
    const own = await make('public');
    await view(own, { cookie: ann });
    expect(await count(own)).toBe(0);
    const priv = await make('private');
    expect((await view(priv)).status).toBe(404);
    expect(await count(priv)).toBe(0);
    const hidden = await make('public');
    await repo.setRecipeHidden(t.db, hidden, true);
    expect((await view(hidden, { ip: '198.51.100.20' })).status).toBe(404);
    expect(await count(hidden)).toBe(0);
  });

  test('never counted: crawlers, link previews, scripts, prefetches, and requests that are not the page itself', async () => {
    const id = await make('public');
    for (const o of [
      { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
      { ua: 'facebookexternalhit/1.1' },
      { ua: 'curl/8.4.0' },
      { purpose: 'prefetch' },
      { site: 'cross-site' },
      { site: 'none' },
    ]) {
      expect((await view(id, { ...o, ip: '198.51.100.30' })).status).toBe(204);
    }
    expect(await count(id)).toBe(0);
  });

  test('a recipe the caller may not read is a 404, and the answer for a counted view is the same 204', async () => {
    const priv = await make('private');
    expect((await view(priv, { cookie: bob })).status).toBe(404);
    const id = await make('public');
    const first = await view(id, { ip: '198.51.100.40' });
    const again = await view(id, { ip: '198.51.100.40' });
    expect([first.status, again.status]).toEqual([204, 204]);
    expect(await first.text()).toBe(await again.text());
  });

  test('yesterday’s visitor keys are purged; today’s stay', async () => {
    const id = await make('public');
    await repo.recordView(t.db, id, 'old-key', '2026-12-10');
    await repo.recordView(t.db, id, 'new-key', '2026-12-18');
    await repo.purgeViewVisitors(t.db, '2026-12-18');
    expect(await repo.recordView(t.db, id, 'old-key', '2026-12-10')).toBe(true); // it was gone, so it counts again
    expect(await repo.recordView(t.db, id, 'new-key', '2026-12-18')).toBe(false); // still remembered
  });

  test('a script cannot flood the route', async () => {
    const id = await make('public');
    const statuses: number[] = [];
    for (let i = 0; i < 35; i++) statuses.push((await view(id, { ip: '198.51.100.50' })).status);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThan(0);
  });
  test('a Followers recipe is never counted, even when a follower reads it', async () => {
    await repo.updateInstanceSettings(t.db, { social: true });
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'viewann', profilePublic: true })).status).toBe(200);
    expect((await api.call('POST', '/social/follows', bob, { handle: 'viewann' })).status).toBe(204);
    const id = await make('followers');
    expect((await view(id, { cookie: bob })).status).toBe(204); // 204, not 404: Bob can read it
    expect(await count(id)).toBe(0);
  });
});

describe.skipIf(!testDatabaseUrl)('view counting switched off', () => {
  let t: FreshDb;
  let api: RecipeApi;
  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t, { viewCounts: { enabled: false, secret: SECRET } });
  });
  afterAll(() => t.drop());

  test('the route answers but nothing is counted, and the instance says so', async () => {
    const ann = await api.signUp('Ann');
    const { id } = (await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as { id: string };
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'public' });
    const res = await api.app.request(`/api/views/recipes/${id}`, {
      method: 'POST',
      headers: { 'user-agent': CHROME, 'sec-fetch-site': 'same-origin' },
    });
    expect(res.status).toBe(204);
    const recipe = (await (await api.call('GET', `/recipes/${id}`, ann)).json()) as { viewCount: number };
    expect(recipe.viewCount).toBe(0);
    expect(((await (await api.call('GET', '/instance', '')).json()) as { viewCounts: boolean }).viewCounts).toBe(false);
  });
});
