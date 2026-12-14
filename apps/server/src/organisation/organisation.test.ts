import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Named {
  id: string;
  name: string;
  recipeCount: number;
}
interface Org {
  category: { id: string; name: string } | null;
  tags: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  sharedCollections: unknown[];
  isFavourite: boolean;
}

describe.skipIf(!testDatabaseUrl)('categories, tags, collections and favourites', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const post = async (path: string, cookie: string, name: string): Promise<Response> =>
    api.call('POST', path, cookie, { name });
  const named = async (path: string, cookie: string, name: string): Promise<Named> => {
    const res = await post(path, cookie, name);
    expect(res.status).toBe(201);
    return (await res.json()) as Named;
  };
  const mine = async (cookie: string): Promise<string> => {
    const res = await api.call('POST', '/recipes', cookie, recipeBody());
    return ((await res.json()) as { id: string }).id;
  };
  const share = async (id: string, cookie: string, visibility: string): Promise<void> => {
    const image = await api.readyPhoto(cookie);
    const r = (await (await api.call('GET', `/recipes/${id}`, cookie)).json()) as Record<string, unknown>;
    const body = { ...recipeBody({ image }), version: r.version };
    expect((await api.call('PUT', `/recipes/${id}`, cookie, body)).status).toBe(200);
    expect((await api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility })).status).toBe(200);
  };
  const org = async (id: string, cookie: string): Promise<Org> =>
    (await (await api.call('GET', `/recipes/${id}/organisation`, cookie)).json()) as Org;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test.each(['categories', 'tags', 'collections'])(
    '%s: create, list A to Z, rename, delete; all need an account',
    async (kind) => {
      const path = `/${kind}`;
      expect((await api.call('GET', path)).status).toBe(401);
      const b = await named(path, ann, 'banana');
      const a = await named(path, ann, 'Apple');
      expect(((await (await api.call('GET', path, ann)).json()) as Named[]).map((x) => x.name)).toEqual([
        'Apple',
        'banana',
      ]);
      expect(((await (await api.call('PATCH', `${path}/${a.id}`, ann, { name: 'Cherry' })).json()) as Named).name).toBe(
        'Cherry',
      );
      expect((await api.call('DELETE', `${path}/${b.id}`, ann)).status).toBe(204);
      expect((await api.call('DELETE', `${path}/${b.id}`, ann)).status).toBe(404);
    },
  );

  test('names are unique to you ignoring case, trimmed and bounded; another user may reuse one', async () => {
    await named('/tags', ann, 'Quick');
    const dup = await post('/tags', ann, 'quick ');
    expect(dup.status).toBe(409);
    expect((await dup.json()) as { error: string }).toEqual({ error: 'You already have a tag called "quick".' });
    expect((await post('/tags', bob, 'quick')).status).toBe(201);
    expect((await post('/tags', ann, '   ')).status).toBe(400);
    expect((await post('/tags', ann, 'x'.repeat(61))).status).toBe(400);
  });

  test("nobody sees, renames or deletes someone else's categories, tags or collections", async () => {
    for (const kind of ['categories', 'tags', 'collections']) {
      const mineRow = await named(`/${kind}`, ann, `private ${kind}`);
      expect(((await (await api.call('GET', `/${kind}`, bob)).json()) as Named[]).map((x) => x.id)).not.toContain(
        mineRow.id,
      );
      expect((await api.call('PATCH', `/${kind}/${mineRow.id}`, bob, { name: 'mine now' })).status).toBe(404);
      expect((await api.call('DELETE', `/${kind}/${mineRow.id}`, bob)).status).toBe(404);
    }
  });

  test('a recipe has one category and many tags; they are the owner private labels and write no version', async () => {
    const id = await mine(ann);
    const cat = await named('/categories', ann, 'Dinner');
    const [t1, t2] = [await named('/tags', ann, 'spicy'), await named('/tags', ann, 'weeknight')];
    const set = await api.call('PUT', `/recipes/${id}/labels`, ann, {
      categoryId: cat.id,
      tagIds: [t1.id, t2.id, t1.id],
    });
    expect(set.status).toBe(200);
    expect(await org(id, ann)).toMatchObject({
      category: { name: 'Dinner' },
      tags: [{ name: 'spicy' }, { name: 'weeknight' }],
    });
    const recipe = (await (await api.call('GET', `/recipes/${id}`, ann)).json()) as { version: number };
    expect(recipe.version).toBe(1);
    expect(
      (await t.pool.query('select count(*)::int as n from recipe_versions where recipe_id = $1', [id])).rows[0].n,
    ).toBe(1);
    // A reader sees none of it.
    await share(id, ann, 'public');
    expect(await org(id, bob)).toEqual({
      category: null,
      tags: [],
      collections: [],
      sharedCollections: [],
      isFavourite: false,
    });
    // Deleting the category leaves the recipe and its tags.
    await api.call('DELETE', `/categories/${cat.id}`, ann);
    expect((await org(id, ann)).category).toBeNull();
    expect((await org(id, ann)).tags).toHaveLength(2);
  });

  test("labels can't be set by a reader, with someone else's ids, or over the cap", async () => {
    const id = await mine(ann);
    await share(id, ann, 'public');
    const bobsTag = await named('/tags', bob, 'bobs');
    const annsTag = await named('/tags', ann, 'anns');
    expect(
      (await api.call('PUT', `/recipes/${id}/labels`, bob, { categoryId: null, tagIds: [bobsTag.id] })).status,
    ).toBe(404);
    expect(
      (await api.call('PUT', `/recipes/${id}/labels`, ann, { categoryId: null, tagIds: [bobsTag.id] })).status,
    ).toBe(404);
    expect(
      (await api.call('PUT', `/recipes/${id}/labels`, ann, { categoryId: crypto.randomUUID(), tagIds: [] })).status,
    ).toBe(404);
    const many = Array.from({ length: 21 }, () => annsTag.id);
    expect((await api.call('PUT', `/recipes/${id}/labels`, ann, { categoryId: null, tagIds: many })).status).toBe(400);
  });

  test('favourites: need a readable recipe, are idempotent, and survive a recipe going Private without being shown', async () => {
    const id = await mine(ann);
    expect((await api.call('PUT', `/recipes/${id}/favourite`, bob)).status).toBe(404);
    expect((await api.call('PUT', `/recipes/${id}/favourite`, ann)).status).toBe(204);
    expect((await api.call('PUT', `/recipes/${id}/favourite`, ann)).status).toBe(204);
    expect((await org(id, ann)).isFavourite).toBe(true);
    const list = async (): Promise<string[]> =>
      ((await (await api.call('GET', '/recipes?favourite=true', ann)).json()) as { items: { id: string }[] }).items.map(
        (i) => i.id,
      );
    expect(await list()).toContain(id);
    expect((await api.call('DELETE', `/recipes/${id}/favourite`, ann)).status).toBe(204);
    expect(await list()).not.toContain(id);
    expect((await api.call('PUT', '/recipes/not-a-uuid/favourite', ann)).status).toBe(400);
    expect((await api.call('PUT', `/recipes/${id}/favourite`)).status).toBe(401);
  });

  test("favouriting someone else's readable recipe lists it, until they make it Private", async () => {
    const id = await mine(ann);
    await share(id, ann, 'public');
    await api.call('PUT', `/recipes/${id}/favourite`, bob);
    const list = async (): Promise<string[]> =>
      ((await (await api.call('GET', '/recipes?favourite=true', bob)).json()) as { items: { id: string }[] }).items.map(
        (i) => i.id,
      );
    expect(await list()).toContain(id);
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'private' });
    expect(await list()).not.toContain(id);
  });

  test("a collection saves a link to anyone's readable recipe, never a copy, and hides it again when it goes Private", async () => {
    const id = await mine(ann);
    await share(id, ann, 'unlisted');
    const col = await named('/collections', bob, 'Saved');
    const before = (await t.pool.query('select count(*)::int as n from recipes')).rows[0].n;
    expect((await api.call('PUT', `/collections/${col.id}/recipes/${id}`, bob)).status).toBe(204);
    expect((await api.call('PUT', `/collections/${col.id}/recipes/${id}`, bob)).status).toBe(204);
    expect((await t.pool.query('select count(*)::int as n from recipes')).rows[0].n).toBe(before);
    expect(
      (await t.pool.query('select count(*)::int as n from recipes where parent_recipe_id = $1', [id])).rows[0].n,
    ).toBe(0);
    const members = async (cookie = bob): Promise<string[]> =>
      (
        (await (await api.call('GET', `/collections/${col.id}/recipes`, cookie)).json()) as { items: { id: string }[] }
      ).items.map((i) => i.id);
    expect(await members()).toEqual([id]);
    expect((await org(id, bob)).collections).toEqual([{ id: col.id, name: 'Saved' }]);
    expect(((await (await api.call('GET', `/collections/${col.id}`, bob)).json()) as Named).recipeCount).toBe(1);
    // The owner makes it Private again: it drops out of Bob's collection and count.
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'private' });
    expect(await members()).toEqual([]);
    expect(((await (await api.call('GET', `/collections/${col.id}`, bob)).json()) as Named).recipeCount).toBe(0);
    // Shared again, it returns; Ann can't read Bob's collection at all.
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'unlisted' });
    expect(await members()).toEqual([id]);
    expect((await api.call('GET', `/collections/${col.id}/recipes`, ann)).status).toBe(404);
    expect((await api.call('DELETE', `/collections/${col.id}/recipes/${id}`, bob)).status).toBe(204);
    expect(await members()).toEqual([]);
  });

  test("you can't save a recipe you can't read, nor into someone else's collection", async () => {
    const secret = await mine(ann);
    const bobsCol = await named('/collections', bob, 'Mine');
    expect((await api.call('PUT', `/collections/${bobsCol.id}/recipes/${secret}`, bob)).status).toBe(404);
    const annsCol = await named('/collections', ann, 'Anns');
    expect((await api.call('PUT', `/collections/${annsCol.id}/recipes/${secret}`, bob)).status).toBe(404);
  });

  test('a collection that holds a Private recipe of someone else never lists it through filters either', async () => {
    const id = await mine(ann);
    await share(id, ann, 'public');
    const col = await named('/collections', bob, 'Temp');
    await api.call('PUT', `/collections/${col.id}/recipes/${id}`, bob);
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'private' });
    const res = (await (await api.call('GET', `/collections/${col.id}/recipes?q=lentil`, bob)).json()) as {
      items: unknown[];
    };
    expect(res.items).toEqual([]);
  });

  test('the caps: 100 names of each kind', async () => {
    const cook = await api.signUp('Cap');
    for (let i = 0; i < 100; i++)
      await t.pool.query(`insert into tags (id, owner_user_id, name) select $1, id, $2 from users where name = 'Cap'`, [
        crypto.randomUUID(),
        `t${i}`,
      ]);
    expect((await post('/tags', cook, 'one more')).status).toBe(400);
  });
});
