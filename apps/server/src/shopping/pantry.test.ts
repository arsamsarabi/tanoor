// The pantry: a shopping list of a second kind, and the "already have" marks it puts on lists.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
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

  test('no tick, and it cannot be renamed or deleted; a list takes none of its details', async () => {
    const path = `/shopping-lists/${pantry}`;
    const item = await json<Item>(add(ann, pantry, 'Potatoes'));
    expect(item).toMatchObject({ name: 'Potatoes', onHand: false, expires: null, image: null });
    const list = await make(ann, '/shopping-lists', { name: 'No details' });
    const onList = await json<Item>(add(ann, list, 'peas'));
    for (const [method, url, body] of [
      ['PATCH', `${path}/items/${item.id}`, { checked: true }],
      ['PATCH', path, { name: 'Larder' }],
      ['DELETE', path, undefined],
      ['POST', `/shopping-lists/${list}/items`, { name: 'flour', expires: '2027-01-01' }],
      ['POST', `/shopping-lists/${list}/items`, { name: 'flour', location: 'fridge' }],
      ['PATCH', `/shopping-lists/${list}/items/${onList.id}`, { description: 'x' }],
      ['POST', `${path}/items`, { name: 'flour', expires: '2027-02-30' }],
      ['POST', `${path}/items`, { name: 'flour', location: 'x'.repeat(41) }],
      ['POST', `${path}/items`, { name: 'flour', description: 'x'.repeat(1001) }],
      ['POST', `${path}/items`, { name: 'flour', image: crypto.randomUUID() }],
    ] as const) {
      expect((await api.call(method, url, ann, body)).status, `${method} ${url} ${JSON.stringify(body)}`).toBe(400);
    }
    // Saying it again, in another form, keeps one item.
    const again = await add(ann, pantry, 'potato');
    expect(again.status).toBe(201);
    expect((await again.json()) as Item).toEqual(item);
    expect((await get(ann, pantry)).itemListElement).toEqual([item]);
    expect((await api.call('DELETE', `/shopping-lists/${list}`, ann)).status).toBe(204);
  });

  test('details are kept and cleared; an undated match takes the amount, a dated one is another batch', async () => {
    const carol = await api.signUp('Carol');
    const id = (await ensure(carol)).id;
    const post = (body: object): Promise<Item> =>
      json<Item>(api.call('POST', `/shopping-lists/${id}/items`, carol, body));
    const eggs = await post({ name: 'eggs', quantity: { value: 6 } });
    expect(await post({ name: 'egg', quantity: { value: 12 } })).toMatchObject({
      id: eggs.id,
      quantity: { value: 12 },
    });
    expect(await post({ name: 'eggs' })).toMatchObject({ id: eggs.id, quantity: { value: 12 } });

    const patch = (body: object): Promise<Item> =>
      json<Item>(api.call('PATCH', `/shopping-lists/${id}/items/${eggs.id}`, carol, body));
    expect(await patch({ expires: '2027-01-09', location: ' Fridge ', description: ' top shelf ' })).toMatchObject({
      expires: '2027-01-09',
      location: 'fridge',
      description: 'top shelf',
    });
    expect((await post({ name: 'eggs' })).id).not.toBe(eggs.id);
    expect(await patch({ expires: null, location: '', description: '  ' })).toMatchObject({
      expires: null,
      location: null,
      description: null,
      quantity: { value: 12 },
    });
  });

  test('a mark carries the latest matching date, or none if any match has no date', async () => {
    const cat = await api.signUp('Cat');
    const id = (await ensure(cat)).id;
    const list = await make(cat, '/shopping-lists', { name: 'Shop' });
    const post = (body: object): Promise<Response> => api.call('POST', `/shopping-lists/${id}/items`, cat, body);
    await post({ name: 'milk', expires: '2027-01-01' });
    await post({ name: 'milk', expires: '2027-01-05' });
    const mark = await json<{ id: string }>(add(cat, list, 'milk'));
    const read = async (): Promise<object | undefined> =>
      (await get(cat, list)).itemListElement.find((i) => i.id === mark.id);
    expect(await read()).toMatchObject({ onHand: true, onHandExpires: '2027-01-05' });
    await post({ name: 'milk' });
    expect(await read()).toMatchObject({ onHand: true, onHandExpires: null });
  });

  test("a photo: your own unused upload, seen by whoever may view the pantry, and nobody else's by id", async () => {
    const [eve, max, sue, out] = await Promise.all(['Eve', 'Max', 'Sue', 'Out'].map((n) => api.signUp(n)));
    const hid = await make(eve as string, '/households', { name: 'Photos' });
    for (const [who, roleName] of [
      [max, 'member'],
      [sue, 'viewer'],
    ] as const) {
      const { code } = await json<{ code: string }>(api.call('POST', `/households/${hid}/invites`, eve, { roleName }));
      await api.call('POST', '/household-invites/accept', who, { code });
    }
    const id = (await ensure(eve as string)).id;
    const post = (who: string | undefined, body: object): Promise<Response> =>
      api.call('POST', `/shopping-lists/${id}/items`, who, body);
    const see = async (who: string | undefined, photo: string): Promise<number> =>
      (await api.call('GET', `/media/${photo}/thumb`, who)).status;
    await api.call('PUT', `/households/${hid}/grants/shoppingList/${id}`, eve, {});

    const eves = await api.readyPhoto(eve as string);
    const maxes = await api.readyPhoto(max as string);
    const used = await api.readyPhoto(eve as string);
    await api.call('POST', '/recipes', eve, recipeBody({ image: used }));
    // Somebody else's upload, or one on a recipe, is refused: it would open it to the whole household.
    expect((await post(max, { name: 'jam', image: eves })).status).toBe(400);
    expect((await post(eve, { name: 'jam', image: used })).status).toBe(400);
    const jam = await json<Item>(post(eve, { name: 'jam', image: eves }));
    expect((await post(eve, { name: 'ham', image: eves })).status).toBe(400);
    const patch = (body: object): Promise<Response> =>
      api.call('PATCH', `/shopping-lists/${id}/items/${jam.id}`, max, body);
    // Keeping the photo while another member edits is fine.
    expect((await patch({ image: eves, description: 'plum' })).status).toBe(200);
    expect((await post(max, { name: 'pie', image: maxes })).status).toBe(201);

    for (const who of [eve, max, sue]) {
      expect(await see(who, eves)).toBe(200);
      expect(await see(who, maxes)).toBe(200);
    }
    expect(await see(out, eves)).toBe(404);
    await api.call('DELETE', `/households/${hid}/grants/shoppingList/${id}`, eve);
    expect(await see(sue, eves)).toBe(404);
    expect(await see(sue, maxes)).toBe(404);
    // The uploader still has their own.
    expect(await see(max, maxes)).toBe(200);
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
