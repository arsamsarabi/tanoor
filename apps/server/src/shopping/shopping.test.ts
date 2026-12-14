import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi } from '@/testing';
import { SHOPPING_LIMITS } from './schemas';

interface Item {
  id: string;
  name: string;
  quantity: { value: number; maxValue?: number } | null;
  unitText: string | null;
  checked: boolean;
}
interface List {
  id: string;
  name: string;
  itemListElement: Item[];
}

describe.skipIf(!testDatabaseUrl)('shopping lists', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const make = async (cookie: string, name: string): Promise<List> => {
    const res = await api.call('POST', '/shopping-lists', cookie, { name });
    expect(res.status).toBe(201);
    return (await res.json()) as List;
  };
  const add = async (cookie: string, listId: string, body: Record<string, unknown>): Promise<Item> => {
    const res = await api.call('POST', `/shopping-lists/${listId}/items`, cookie, body);
    expect(res.status).toBe(201);
    return (await res.json()) as Item;
  };
  const get = async (cookie: string, id: string): Promise<List> =>
    (await (await api.call('GET', `/shopping-lists/${id}`, cookie)).json()) as List;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('create, add, tick, change, remove, rename and delete', async () => {
    const list = await make(ann, ' Weekly ');
    expect(list).toMatchObject({ name: 'Weekly', itemListElement: [] });
    const potatoes = await add(ann, list.id, { name: 'potatoes', quantity: { value: 2 }, unitText: 'kg' });
    const milk = await add(ann, list.id, { name: 'milk' });
    expect(milk).toMatchObject({ quantity: null, unitText: null, checked: false });

    const item = `/shopping-lists/${list.id}/items/${potatoes.id}`;
    expect((await api.call('PATCH', item, ann, { checked: true })).status).toBe(200);
    const changed = await api.call('PATCH', item, ann, { quantity: { value: 3 }, unitText: ' ' });
    expect(await changed.json()).toMatchObject({ quantity: { value: 3 }, unitText: null, checked: true });
    // Ticking keeps the order.
    expect((await get(ann, list.id)).itemListElement.map((i) => i.name)).toEqual(['potatoes', 'milk']);
    const all = (await (await api.call('GET', '/shopping-lists', ann)).json()) as Record<string, unknown>[];
    expect(all).toEqual([expect.objectContaining({ id: list.id, itemCount: 2, uncheckedCount: 1 })]);

    expect((await api.call('DELETE', item, ann)).status).toBe(204);
    expect((await api.call('DELETE', item, ann)).status).toBe(404);
    const renamed = await api.call('PATCH', `/shopping-lists/${list.id}`, ann, { name: 'Saturday' });
    expect(((await renamed.json()) as List).name).toBe('Saturday');
    expect((await api.call('DELETE', `/shopping-lists/${list.id}`, ann)).status).toBe(204);
    expect((await api.call('GET', `/shopping-lists/${list.id}`, ann)).status).toBe(404);
    expect((await t.pool.query('select count(*)::int as n from shopping_list_items')).rows[0]?.n).toBe(0);
  });

  test('signed out is 401 on every route', async () => {
    const id = crypto.randomUUID();
    for (const [method, path] of [
      ['GET', '/shopping-lists'],
      ['POST', '/shopping-lists'],
      ['GET', `/shopping-lists/${id}`],
      ['PATCH', `/shopping-lists/${id}`],
      ['DELETE', `/shopping-lists/${id}`],
      ['POST', `/shopping-lists/${id}/items`],
      ['PATCH', `/shopping-lists/${id}/items/${id}`],
      ['DELETE', `/shopping-lists/${id}/items/${id}`],
    ] as const) {
      expect((await api.call(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  test("another user's list is 404 on every route, and nothing changes", async () => {
    const list = await make(ann, 'Private');
    const item = await add(ann, list.id, { name: 'saffron' });
    const own = await make(bob, 'Bobs');
    const path = `/shopping-lists/${list.id}`;
    for (const [method, url, body] of [
      ['GET', path, undefined],
      ['PATCH', path, { name: 'mine now' }],
      ['DELETE', path, undefined],
      ['POST', `${path}/items`, { name: 'bleach' }],
      ['PATCH', `${path}/items/${item.id}`, { checked: true }],
      ['DELETE', `${path}/items/${item.id}`, undefined],
      // Ann's item through Bob's own list.
      ['PATCH', `/shopping-lists/${own.id}/items/${item.id}`, { checked: true }],
      ['DELETE', `/shopping-lists/${own.id}/items/${item.id}`, undefined],
    ] as const) {
      expect((await api.call(method, url, bob, body)).status, `${method} ${url}`).toBe(404);
    }
    expect((await get(ann, list.id)).itemListElement).toEqual([item]);
    expect((await get(ann, list.id)).name).toBe('Private');
    const bobs = (await (await api.call('GET', '/shopping-lists', bob)).json()) as { id: string }[];
    expect(bobs.map((l) => l.id)).toEqual([own.id]);
  });

  test('input is bounded', async () => {
    const list = await make(ann, 'Bounds');
    const items = `/shopping-lists/${list.id}/items`;
    const item = await add(ann, list.id, { name: 'eggs' });
    for (const body of [
      { name: ' ' },
      { name: 'x'.repeat(SHOPPING_LIMITS.itemName + 1) },
      { name: 'eggs', quantity: { value: 0 } },
      { name: 'eggs', quantity: { value: 3, maxValue: 2 } },
      { name: 'eggs', unitText: 'x'.repeat(SHOPPING_LIMITS.unitText + 1) },
      { name: 'eggs', checked: true },
    ]) {
      expect((await api.call('POST', items, ann, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await api.call('PATCH', `${items}/${item.id}`, ann, {})).status).toBe(400);
    expect((await api.call('POST', '/shopping-lists', ann, { name: '  ' })).status).toBe(400);
  });

  test('lists and items stop at their limits', async () => {
    const carl = await api.signUp('Carl');
    const list = await make(carl, 'Full');
    await t.pool.query(
      `insert into shopping_list_items (id, list_id, name) select gen_random_uuid(), $1, 'x' from generate_series(1, $2::int)`,
      [list.id, SHOPPING_LIMITS.items],
    );
    expect((await api.call('POST', `/shopping-lists/${list.id}/items`, carl, { name: 'one more' })).status).toBe(400);
    for (let i = 1; i < SHOPPING_LIMITS.lists; i++) await make(carl, `List ${i}`);
    expect((await api.call('POST', '/shopping-lists', carl, { name: 'one more' })).status).toBe(400);
  });
});
