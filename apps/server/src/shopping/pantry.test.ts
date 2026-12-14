// The pantry: a shopping list of a second kind, and the "already have" marks it puts on lists.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi } from '@/testing';
import { SHOPPING_LIMITS } from './schemas';

interface Item {
  id: string;
  name: string;
  checked: boolean;
  onHand: boolean;
}
interface List {
  id: string;
  kind: string;
  isOwner: boolean;
  canEdit: boolean;
  itemListElement: Item[];
}

describe.skipIf(!testDatabaseUrl)('the pantry', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // owns the pantry
  let bob = ''; // joins as a member
  let vic = ''; // joins as a viewer
  let dan = ''; // stays outside
  let home = '';
  let pantry = '';
  let bobs = ''; // Bob's shopping list

  const json = async <T>(res: Promise<Response>): Promise<T> => (await (await res).json()) as T;
  const ensure = (cookie: string): Promise<List> => json<List>(api.call('PUT', '/pantry', cookie));
  const make = async (cookie: string, path: string, body: object): Promise<string> =>
    (await json<{ id: string }>(api.call('POST', path, cookie, body))).id;
  const add = (cookie: string, listId: string, name: string): Promise<Response> =>
    api.call('POST', `/shopping-lists/${listId}/items`, cookie, { name });
  const get = (cookie: string, id: string): Promise<List> =>
    json<List>(api.call('GET', `/shopping-lists/${id}`, cookie));
  const marks = async (cookie: string, id: string): Promise<string[]> =>
    (await get(cookie, id)).itemListElement.filter((i) => i.onHand).map((i) => i.name);
  const userId = async (cookie: string): Promise<string> =>
    (await json<{ user: { id: string } }>(api.call('GET', '/auth/get-session', cookie))).user.id;
  const share = (): Promise<Response> => api.call('PUT', `/households/${home}/grants/shoppingList/${pantry}`, ann, {});
  const join = async (who: string, roleName: string): Promise<void> => {
    const { code } = await json<{ code: string }>(api.call('POST', `/households/${home}/invites`, ann, { roleName }));
    expect((await api.call('POST', '/household-invites/accept', who, { code })).status).toBe(200);
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    vic = await api.signUp('Vic');
    dan = await api.signUp('Dan');
    home = await make(ann, '/households', { name: 'Home' });
    await join(bob, 'member');
    await join(vic, 'viewer');
    bobs = await make(bob, '/shopping-lists', { name: 'Weekly' });
  });
  afterAll(() => t.drop());

  test('one pantry a user, however often and however fast it is asked for', async () => {
    const made = await Promise.all([ensure(ann), ensure(ann), ensure(ann)]);
    pantry = made[0]?.id ?? '';
    expect(made.map((p) => p.id)).toEqual([pantry, pantry, pantry]);
    expect(made[0]).toMatchObject({ kind: 'pantry', isOwner: true, canEdit: true, itemListElement: [] });
    expect((await ensure(ann)).id).toBe(pantry);
    expect((await ensure(bob)).id).not.toBe(pantry);
    expect((await api.call('PUT', '/pantry')).status).toBe(401);
  });

  test('names only: no amount or tick, and it cannot be renamed or deleted', async () => {
    const path = `/shopping-lists/${pantry}`;
    const item = await json<Item>(add(ann, pantry, 'Potatoes'));
    expect(item).toMatchObject({ name: 'Potatoes', onHand: false });
    for (const [method, url, body] of [
      ['POST', `${path}/items`, { name: 'flour', quantity: { value: 2 } }],
      ['POST', `${path}/items`, { name: 'flour', unitText: 'kg' }],
      ['PATCH', `${path}/items/${item.id}`, { checked: true }],
      ['PATCH', `${path}/items/${item.id}`, { quantity: { value: 1 } }],
      ['PATCH', path, { name: 'Larder' }],
      ['DELETE', path, undefined],
    ] as const) {
      expect((await api.call(method, url, ann, body)).status, `${method} ${url} ${JSON.stringify(body)}`).toBe(400);
    }
    // Saying it again, in another form, keeps one item.
    const again = await add(ann, pantry, 'potato');
    expect(again.status).toBe(201);
    expect((await again.json()) as Item).toEqual(item);
    expect((await get(ann, pantry)).itemListElement).toEqual([item]);
  });

  test('it is not one of the 50 lists, and a full one still answers for what it holds', async () => {
    const carl = await api.signUp('Carl');
    const mine = (await ensure(carl)).id;
    for (let i = 0; i < SHOPPING_LIMITS.lists; i++) await make(carl, '/shopping-lists', { name: `List ${i}` });
    expect((await api.call('POST', '/shopping-lists', carl, { name: 'one more' })).status).toBe(400);
    await t.pool.query(
      `insert into shopping_list_items (id, list_id, name) select gen_random_uuid(), $1, 'thing ' || n from generate_series(1, $2::int) n`,
      [mine, SHOPPING_LIMITS.items],
    );
    expect((await add(carl, mine, 'thing 1')).status).toBe(201);
    expect((await add(carl, mine, 'something else')).status).toBe(400);
  });

  test('marks unticked matches on your lists, and stops when the thing is used up', async () => {
    const list = await make(ann, '/shopping-lists', { name: 'Shop' });
    const potatoes = await json<Item>(add(ann, list, 'potato'));
    expect(potatoes.onHand).toBe(true);
    expect((await json<Item>(add(ann, list, 'sweet potatoes'))).onHand).toBe(false);
    expect(await marks(ann, list)).toEqual(['potato']);

    const item = `/shopping-lists/${list}/items/${potatoes.id}`;
    expect(await json(api.call('PATCH', item, ann, { checked: true }))).toMatchObject({ onHand: false });
    expect(await marks(ann, list)).toEqual([]);
    expect(await json(api.call('PATCH', item, ann, { checked: false }))).toMatchObject({ onHand: true });
    // Nothing about the list itself changes.
    const lists = await json<{ id: string }[]>(api.call('GET', '/shopping-lists', ann));
    expect(lists.find((l) => l.id === list)).toMatchObject({ kind: 'list', itemCount: 2, uncheckedCount: 2 });

    const [had] = (await get(ann, pantry)).itemListElement;
    expect((await api.call('DELETE', `/shopping-lists/${pantry}/items/${had?.id}`, ann)).status).toBe(204);
    expect(await marks(ann, list)).toEqual([]);
    expect((await add(ann, pantry, 'Potatoes')).status).toBe(201);
  });

  test('unshared, nobody else can reach it or learns what is in it', async () => {
    await add(bob, bobs, 'potatoes');
    for (const who of [bob, vic, dan])
      expect((await api.call('GET', `/shopping-lists/${pantry}`, who)).status).toBe(404);
    expect(await marks(bob, bobs)).toEqual([]);
  });

  test('shared: a member adds and removes, a viewer reads, both get the marks', async () => {
    expect((await share()).status).toBe(204);
    const added = await add(bob, pantry, 'eggs');
    expect(added.status).toBe(201);
    const { id } = (await added.json()) as Item;
    expect((await api.call('DELETE', `/shopping-lists/${pantry}/items/${id}`, bob)).status).toBe(204);
    expect(await get(vic, pantry)).toMatchObject({ kind: 'pantry', isOwner: false, canEdit: false });
    expect((await add(vic, pantry, 'eggs')).status).toBe(403);
    expect((await api.call('GET', `/shopping-lists/${pantry}`, dan)).status).toBe(404);
    // The owner-only actions stay refused as for any shared list.
    expect((await api.call('DELETE', `/shopping-lists/${pantry}`, bob)).status).toBe(403);

    expect(await marks(bob, bobs)).toEqual(['potatoes']);
    // Marks are the viewer's, whoever owns the list being read.
    expect((await api.call('PUT', `/households/${home}/grants/shoppingList/${bobs}`, bob, {})).status).toBe(204);
    expect(await marks(vic, bobs)).toEqual(['potatoes']);

    const shared = await json<{ items: object[] }>(api.call('GET', `/households/${home}/shared`, vic));
    expect(shared.items).toContainEqual(expect.objectContaining({ resourceId: pantry, isPantry: true }));
    expect(shared.items).toContainEqual(expect.objectContaining({ resourceId: bobs, isPantry: false }));
  });

  test('access and marks go on revoke, leave and removal', async () => {
    const gone = async (who: string): Promise<void> => {
      expect((await api.call('GET', `/shopping-lists/${pantry}`, who)).status).toBe(404);
      expect(await marks(who, who === bob ? bobs : (await ensure(who)).id)).toEqual([]);
    };
    expect((await api.call('DELETE', `/households/${home}/grants/shoppingList/${pantry}`, ann)).status).toBe(204);
    await gone(bob);
    expect((await share()).status).toBe(204);
    expect(await marks(bob, bobs)).toEqual(['potatoes']);
    expect((await api.call('DELETE', `/households/${home}/members/${await userId(bob)}`, bob)).status).toBe(204);
    await gone(bob);
    expect((await api.call('DELETE', `/households/${home}/members/${await userId(vic)}`, ann)).status).toBe(204);
    expect((await api.call('GET', `/shopping-lists/${pantry}`, vic)).status).toBe(404);
  });
});
