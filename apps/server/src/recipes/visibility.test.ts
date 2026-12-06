import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { setRecipeImage } from './recipes-service';

interface Recipe {
  id: string;
  name: string;
  version: number;
  visibility: string;
  dateModified: string;
  datePublished: string | null;
}

describe.skipIf(!testDatabaseUrl)('recipe visibility and the cover rule', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let annId = '';
  let bob = '';

  const create = async (): Promise<Recipe> =>
    (await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as Recipe;
  const share = (id: string, visibility: string, cookie = ann): Promise<Response> =>
    api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility });
  const withCover = async (): Promise<Recipe> => {
    const r = await create();
    await setRecipeImage(t.db, r.id, annId, 'media-1');
    return r;
  };
  const versions = async (id: string): Promise<number> =>
    Number((await t.pool.query('select count(*) from recipe_versions where recipe_id = $1', [id])).rows[0].count);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    annId = (await t.pool.query("select id from users where name = 'Ann'")).rows[0].id;
  });
  afterAll(() => t.drop());

  test('a new recipe is Private', async () => {
    expect((await create()).visibility).toBe('private');
  });

  test('Unlisted and Public are refused without a cover', async () => {
    const r = await create();
    for (const v of ['unlisted', 'public']) {
      const res = await share(r.id, v);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Add a cover photo before sharing this recipe.' });
    }
  });

  test('setting a cover writes a version naming image', async () => {
    const r = await withCover();
    const { rows } = await t.pool.query(
      'select version, changed_fields from recipe_versions where recipe_id = $1 order by version',
      [r.id],
    );
    expect(rows.map((x) => [x.version, x.changed_fields])).toEqual([
      [1, []],
      [2, ['image']],
    ]);
  });

  test("Unlisted opens by link signed out but appears in nobody else's list", async () => {
    const r = await withCover();
    expect((await share(r.id, 'unlisted')).status).toBe(200);
    expect((await api.call('GET', `/recipes/${r.id}`)).status).toBe(200);
    expect((await api.call('GET', `/recipes/${r.id}`, bob)).status).toBe(200);
    const bobs = (await (await api.call('GET', '/recipes', bob)).json()) as Recipe[];
    expect(bobs.map((x) => x.id)).not.toContain(r.id);
  });

  test('Public opens signed out and records datePublished; Private closes it again', async () => {
    const r = await withCover();
    const pub = (await (await share(r.id, 'public')).json()) as Recipe;
    expect(pub.datePublished).not.toBeNull();
    expect((await api.call('GET', `/recipes/${r.id}`)).status).toBe(200);
    expect((await share(r.id, 'private')).status).toBe(200);
    expect((await api.call('GET', `/recipes/${r.id}`)).status).toBe(404);
  });

  test('visibility changes write no version and leave dateModified', async () => {
    const r = await withCover();
    const before = (await (await api.call('GET', `/recipes/${r.id}`, ann)).json()) as Recipe;
    const after = (await (await share(r.id, 'public')).json()) as Recipe;
    expect(after.version).toBe(before.version);
    expect(after.dateModified).toBe(before.dateModified);
    expect(await versions(r.id)).toBe(2);
  });

  test("clearing a shared recipe's cover is refused", async () => {
    const r = await withCover();
    await share(r.id, 'unlisted');
    await expect(setRecipeImage(t.db, r.id, annId, null)).rejects.toThrow('Add a cover photo');
    expect(await versions(r.id)).toBe(2);
  });

  test('only the owner changes visibility: others 404, signed out 401', async () => {
    const r = await withCover();
    expect((await share(r.id, 'public', bob)).status).toBe(404);
    expect((await share(r.id, 'public', '')).status).toBe(401);
    expect((await share('not-a-uuid', 'public')).status).toBe(400);
    expect(((await (await api.call('GET', `/recipes/${r.id}`, ann)).json()) as Recipe).visibility).toBe('private');
  });
});
