import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { VISITOR_LIMIT } from './routes';

interface Item {
  id: string;
  name: string;
  author: { name: string };
  isFavourite: boolean;
  favouriteCount?: number;
  adaptationCount?: number;
  datePublished?: string;
}
interface Page {
  items: Item[];
  nextOffset: number | null;
}

describe.skipIf(!testDatabaseUrl)('library search and Explore', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  const ids: Record<string, string> = {};

  const ingredient = (name: string): Record<string, unknown> => ({
    name: null,
    items: [
      {
        id: crypto.randomUUID(),
        name,
        quantity: null,
        unitText: null,
        preparation: null,
        optional: false,
        alternatives: [],
      },
    ],
  });

  /** Creates a recipe and gives it the cover that sharing needs, then sets its visibility. */
  async function make(
    cookie: string,
    name: string,
    visibility: string,
    over: Record<string, unknown> = {},
  ): Promise<string> {
    const image = await api.readyPhoto(cookie);
    const res = await api.call('POST', '/recipes', cookie, recipeBody({ name, image, ...over }));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    if (visibility !== 'private')
      expect((await api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility })).status).toBe(200);
    ids[name] = id;
    return id;
  }
  const page = async (path: string, cookie = ''): Promise<Page> => {
    const res = await api.call('GET', path, cookie);
    expect(res.status).toBe(200);
    return (await res.json()) as Page;
  };
  const names = async (path: string, cookie = ''): Promise<string[]> =>
    (await page(path, cookie)).items.map((i) => i.name);
  const setExploreOpen = (open: boolean): Promise<void> =>
    repo.updateInstanceSettings(t.db, { exploreSignedOut: open }).then(() => {});

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    await make(ann, 'Ann private lentils', 'private', { recipeIngredient: [ingredient('lentils')] });
    await make(ann, 'Ann unlisted lentils', 'unlisted', { recipeIngredient: [ingredient('lentils')] });
    await make(ann, 'Ann public lentils', 'public', {
      recipeIngredient: [ingredient('lentils')],
      difficulty: 'easy',
      recipeCuisine: 'Turkish',
    });
    await make(bob, 'Bob public pasta', 'public', {
      recipeIngredient: [ingredient('pasta')],
      difficulty: 'hard',
      prepTime: 'PT1H',
      cookTime: null,
      suitableForDiet: [],
    });
    await make(bob, 'Bob private secret', 'private', { description: 'lentils everywhere' });
  });
  afterAll(() => t.drop());

  test('the library searches your own recipes only, whatever their visibility', async () => {
    expect((await names('/recipes?q=lentils', ann)).sort()).toEqual([
      'Ann private lentils',
      'Ann public lentils',
      'Ann unlisted lentils',
    ]);
    expect(await names('/recipes?q=lentils', bob)).toEqual(['Bob private secret']);
    expect(await names('/recipes?ingredient=pasta', ann)).toEqual([]);
  });

  test('every filter reaches the query', async () => {
    expect(await names('/recipes?difficulty=hard', bob)).toEqual(['Bob public pasta']);
    expect(await names('/recipes?cuisine=turkish&ingredient=lent', ann)).toEqual(['Ann public lentils']);
    expect(await names('/recipes?maxMinutes=45', bob)).toEqual(['Bob private secret']);
    // The library has one fixed order; sorts belong to Explore.
    expect((await api.call('GET', '/recipes?sort=newest', bob)).status).toBe(400);
  });

  test('hostile text and parameters are safe or refused', async () => {
    for (const q of ["'; drop table recipes; --", 'a:*|!b', '%5C', '%25'])
      expect((await api.call('GET', `/recipes?q=${q}`, ann)).status).toBe(200);
    for (const bad of [
      'limit=0',
      'limit=500',
      'offset=-1',
      'maxMinutes=0',
      'category=nope',
      'unknown=1',
      'diet=Paleo',
    ]) {
      expect((await api.call('GET', `/recipes?${bad}`, ann)).status).toBe(400);
    }
    expect((await api.call('GET', '/recipes?q=x')).status).toBe(401);
  });

  test('paging follows nextOffset', async () => {
    const first = await page('/recipes?limit=2', ann);
    expect(first.items).toHaveLength(2);
    expect(first.nextOffset).toBe(2);
    const second = await page('/recipes?limit=2&offset=2', ann);
    expect(second).toMatchObject({ nextOffset: null });
    expect(new Set([...first.items, ...second.items].map((i) => i.id)).size).toBe(3);
  });

  test('Explore lists Public recipes only, to a signed-in user', async () => {
    const list = await names('/explore', ann);
    expect(list.sort()).toEqual(['Ann public lentils', 'Bob public pasta']);
    // Not through text, ingredient or any sort either.
    for (const sort of ['newest', 'updated', 'favourited', 'adapted']) {
      const found = await names(`/explore?sort=${sort}&q=lentils`, bob);
      expect(found).toEqual(['Ann public lentils']);
      expect(await names(`/explore?sort=${sort}&ingredient=lentils`, bob)).toEqual(['Ann public lentils']);
    }
    expect(await names('/explore?q=secret', bob)).toEqual([]);
  });

  test('Explore never carries labels, and refuses the library-only filters', async () => {
    for (const p of ['category', 'tag', 'favourite']) {
      expect(
        (await api.call('GET', `/explore?${p}=${p === 'favourite' ? 'true' : crypto.randomUUID()}`, ann)).status,
      ).toBe(400);
    }
    const body = JSON.stringify(await page('/explore', ann));
    expect(body).not.toContain('tags');
    expect(body).not.toContain('category');
  });

  test('Explore filters match the library filters', async () => {
    expect(await names('/explore?difficulty=hard', ann)).toEqual(['Bob public pasta']);
    expect(await names('/explore?cuisine=Turkish', ann)).toEqual(['Ann public lentils']);
    expect(await names('/explore?maxMinutes=30', ann)).toEqual(['Ann public lentils']);
  });

  test('the four sorts, and Newest follows when a recipe was made Public', async () => {
    // Bob was made Public last, so Newest starts with Bob; editing Ann bumps Updated, not Newest.
    expect(await names('/explore', ann)).toEqual(['Bob public pasta', 'Ann public lentils']);
    const ann1 = (await (await api.call('GET', `/recipes/${ids['Ann public lentils']}`, ann)).json()) as Record<
      string,
      unknown
    >;
    const edit: Record<string, unknown> = {
      ...ann1,
      name: 'Ann public lentils',
      notes: 'edited',
      version: ann1.version,
    };
    for (const k of [
      'id',
      'author',
      'visibility',
      'isOwner',
      'viewCount',
      'hidden',
      'isBasedOn',
      'isBasedOnUrl',
      'unverifiedFields',
      'unparsedIngredientIds',
      'dateCreated',
      'dateModified',
      'datePublished',
    ])
      delete edit[k];
    expect((await api.call('PUT', `/recipes/${ids['Ann public lentils']}`, ann, edit)).status).toBe(200);
    expect(await names('/explore?sort=newest', ann)).toEqual(['Bob public pasta', 'Ann public lentils']);
    expect(await names('/explore?sort=updated', ann)).toEqual(['Ann public lentils', 'Bob public pasta']);
    await api.call('PUT', `/recipes/${ids['Bob public pasta']}/favourite`, ann);
    await api.call('PUT', `/recipes/${ids['Bob public pasta']}/favourite`, bob);
    expect((await names('/explore?sort=favourited', ann))[0]).toBe('Bob public pasta');
    const adapted = await api.call('POST', `/recipes/${ids['Ann public lentils']}/adaptations`, bob);
    expect(adapted.status).toBe(201);
    expect((await names('/explore?sort=adapted', ann))[0]).toBe('Ann public lentils');
    const top = (await page('/explore?sort=favourited', ann)).items[0];
    expect(top).toMatchObject({ favouriteCount: 2, isFavourite: true, author: { name: 'Bob' } });
    expect(top?.datePublished).toBeString();
  });

  test('Show: Following lists Followers recipes of followed cooks only with social on; Hearted needs none', async () => {
    await make(bob, 'Bob followers pilau', 'followers');
    await make(bob, 'Bob unlisted pilau', 'unlisted');
    const bobId = (await t.pool.query<{ id: string }>("select id from users where name = 'Bob'")).rows[0]?.id;
    const annId = (await t.pool.query<{ id: string }>("select id from users where name = 'Ann'")).rows[0]?.id;
    await t.pool.query('insert into user_follows (user_id, follows_user_id) values ($1, $2) on conflict do nothing', [
      annId,
      bobId,
    ]);
    await repo.updateInstanceSettings(t.db, { social: true });
    const following = await names('/explore?show=following', ann);
    expect(following).toContain('Bob followers pilau');
    expect(following).not.toContain('Bob unlisted pilau');
    expect(following.every((n) => n.startsWith('Bob'))).toBe(true);
    expect(await names('/explore?show=following', bob)).toEqual([]);
    // A follower sees the Followers recipe nowhere else in Explore.
    expect(await names('/explore', ann)).not.toContain('Bob followers pilau');
    await repo.updateInstanceSettings(t.db, { social: false });
    expect(await names('/explore?show=following', ann)).toEqual([]);
    await setExploreOpen(true);
    expect(await names('/explore?show=following')).toEqual([]);
    expect(await names('/explore?show=hearted')).toEqual([]);
    await setExploreOpen(false);
    expect((await api.call('GET', '/explore?show=nobody', ann)).status).toBe(400);
  });

  test('a visitor needs the instance setting, checked on every request', async () => {
    await setExploreOpen(false);
    const closed = await api.call('GET', '/explore');
    expect(closed.status).toBe(401);
    expect(await closed.json()).toEqual({ error: 'Not signed in' });
    await setExploreOpen(true);
    const open = await page('/explore');
    expect(open.items.map((i) => i.name).sort()).toEqual(['Ann public lentils', 'Bob public pasta']);
    expect(open.items.every((i) => i.isFavourite === false)).toBe(true);
    await setExploreOpen(false);
    expect((await api.call('GET', '/explore')).status).toBe(401);
  });

  test('visitors are rate limited, signed-in users are not', async () => {
    await setExploreOpen(true);
    const statuses: number[] = [];
    for (let i = 0; i < VISITOR_LIMIT.limit + 5; i++) statuses.push((await api.call('GET', '/explore?limit=1')).status);
    expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(VISITOR_LIMIT.limit);
    expect(statuses.at(-1)).toBe(429);
    for (let i = 0; i < 5; i++) expect((await api.call('GET', '/explore?limit=1', ann)).status).toBe(200);
    await setExploreOpen(false);
  });
});
