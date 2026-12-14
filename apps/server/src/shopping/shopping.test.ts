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

describe.skipIf(!testDatabaseUrl)('a shopping list shared with a household', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // owns the list
  let ada = ''; // admin
  let bob = ''; // member
  let vic = ''; // viewer
  let dan = ''; // not in the household
  let home = '';
  let list = '';
  let item = '';

  const id = async (res: Promise<Response>): Promise<string> => ((await (await res).json()) as { id: string }).id;
  const join = async (owner: string, who: string, household: string, roleName: string): Promise<void> => {
    const made = await api.call('POST', `/households/${household}/invites`, owner, { roleName });
    const { code } = (await made.json()) as { code: string };
    expect((await api.call('POST', '/household-invites/accept', who, { code })).status).toBe(200);
  };
  const share = (cookie: string, household: string, listId: string, permissions = {}): Promise<Response> =>
    api.call('PUT', `/households/${household}/grants/shoppingList/${listId}`, cookie, { permissions });
  const userId = async (cookie: string): Promise<string> =>
    ((await (await api.call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id;
  const listed = async (cookie: string): Promise<{ id: string; isOwner: boolean; ownerName: string }[]> =>
    (await (await api.call('GET', '/shopping-lists', cookie)).json()) as never;
  /** The status of read, add, tick, remove (of a missing item), rename, delete, list grants and share. */
  const tries = async (cookie: string): Promise<number[]> => {
    const path = `/shopping-lists/${list}`;
    const calls = [
      api.call('GET', path, cookie),
      api.call('POST', `${path}/items`, cookie, { name: 'bread' }),
      api.call('PATCH', `${path}/items/${item}`, cookie, { checked: true }),
      api.call('DELETE', `${path}/items/${crypto.randomUUID()}`, cookie),
      api.call('PATCH', path, cookie, { name: 'Mine now' }),
      api.call('DELETE', path, cookie),
      api.call('GET', `/grants/shoppingList/${list}`, cookie),
      share(cookie, home, list),
    ];
    return (await Promise.all(calls)).map((r) => r.status);
  };
  // Someone else's list can't be renamed, deleted or shared on, whatever the household role.
  const EDITS = [200, 201, 200, 404, 403, 403, 404, 404];
  const READS = [200, 403, 403, 403, 403, 403, 404, 404];
  const NOTHING = [404, 404, 404, 404, 404, 404, 404, 404];

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    ada = await api.signUp('Ada');
    bob = await api.signUp('Bob');
    vic = await api.signUp('Vic');
    dan = await api.signUp('Dan');
    home = await id(api.call('POST', '/households', ann, { name: 'Home' }));
    await join(ann, ada, home, 'admin');
    await join(ann, bob, home, 'member');
    await join(ann, vic, home, 'viewer');
    list = await id(api.call('POST', '/shopping-lists', ann, { name: 'Weekly' }));
    item = await id(api.call('POST', `/shopping-lists/${list}/items`, ann, { name: 'milk' }));
  });
  afterAll(() => t.drop());

  test('unshared, only the owner can reach it', async () => {
    for (const who of [ada, bob, vic, dan]) expect((await tries(who)).slice(0, 7)).toEqual(NOTHING.slice(0, 7));
    expect(await listed(bob)).toEqual([]);
  });

  test('shared: admin and member change items, a viewer reads, an outsider sees nothing', async () => {
    expect((await share(ann, home, list)).status).toBe(204);
    expect(await tries(ada)).toEqual(EDITS);
    expect(await tries(bob)).toEqual(EDITS);
    expect(await tries(vic)).toEqual(READS);
    expect(await tries(dan)).toEqual(NOTHING);
    const seen = (await (await api.call('GET', `/shopping-lists/${list}`, vic)).json()) as Record<string, unknown>;
    expect(seen).toMatchObject({ isOwner: false, canEdit: false, ownerName: 'Ann' });
    expect(await listed(bob)).toEqual([expect.objectContaining({ id: list, isOwner: false, ownerName: 'Ann' })]);
    expect(await listed(dan)).toEqual([]);
    const shared = (await (await api.call('GET', `/households/${home}/shared`, vic)).json()) as { items: object[] };
    expect(shared.items).toEqual([
      expect.objectContaining({ resourceType: 'shoppingList', permissionType: 'ReadPermission' }),
    ]);
  });

  test('an item id from a shared list opens nothing in a private one', async () => {
    const other = await id(api.call('POST', '/shopping-lists', ann, { name: 'Private' }));
    const hidden = await id(api.call('POST', `/shopping-lists/${other}/items`, ann, { name: 'ring' }));
    for (const path of [`/shopping-lists/${other}/items/${hidden}`, `/shopping-lists/${list}/items/${hidden}`]) {
      expect((await api.call('PATCH', path, bob, { checked: true })).status).toBe(404);
      expect((await api.call('DELETE', path, bob)).status).toBe(404);
    }
  });

  test('a grant cannot let a viewer write; one that narrows a member is honoured', async () => {
    expect((await share(ann, home, list, { viewer: 'WritePermission' })).status).toBe(400);
    expect((await share(ann, home, list, { member: 'ReadPermission' })).status).toBe(204);
    expect(await tries(bob)).toEqual(READS);
    expect((await share(ann, home, list, { member: 'none' })).status).toBe(204);
    expect(await tries(bob)).toEqual(NOTHING);
    expect(await listed(bob)).toEqual([]);
    expect((await share(ann, home, list)).status).toBe(204);
  });

  test('through two households it shows once, with the stronger permission', async () => {
    const flat = await id(api.call('POST', '/households', ann, { name: 'Flat' }));
    await join(ann, vic, flat, 'member');
    expect((await share(ann, flat, list)).status).toBe(204);
    expect((await listed(vic)).filter((l) => l.id === list)).toHaveLength(1);
    expect((await api.call('POST', `/shopping-lists/${list}/items`, vic, { name: 'jam' })).status).toBe(201);
    expect((await api.call('DELETE', `/households/${flat}/grants/shoppingList/${list}`, ann)).status).toBe(204);
    expect((await api.call('POST', `/shopping-lists/${list}/items`, vic, { name: 'jam' })).status).toBe(403);
  });

  test('the export names the lists you shared, and holds no one else’s list', async () => {
    const read = async (cookie: string): Promise<string> => {
      const res = await api.call('GET', '/me/export', cookie);
      return new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await res.arrayBuffer())));
    };
    expect(await read(ann)).toContain('"sharedShoppingLists": [\n        "Weekly"');
    expect(await read(bob)).not.toContain('Weekly');
  });

  test('access ends when the member leaves, and when the owner stops being able to share', async () => {
    expect((await api.call('DELETE', `/households/${home}/members/${await userId(bob)}`, bob)).status).toBe(204);
    expect(await tries(bob)).toEqual(NOTHING);
    // Ada takes over the household and makes Ann a viewer: what Ann shared stops.
    const adaId = await userId(ada);
    const annId = await userId(ann);
    await api.call('PATCH', `/households/${home}/members/${adaId}`, ann, { roleName: 'owner' });
    expect((await api.call('PATCH', `/households/${home}/members/${annId}`, ada, { roleName: 'viewer' })).status).toBe(
      204,
    );
    expect((await tries(vic)).slice(0, 7)).toEqual(NOTHING.slice(0, 7));
    const left = await t.pool.query('select count(*)::int as n from resource_grants where shopping_list_id = $1', [
      list,
    ]);
    expect(left.rows[0].n).toBe(0);
  });
});
