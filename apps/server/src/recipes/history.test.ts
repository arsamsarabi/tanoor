import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Recipe {
  id: string;
  version: number;
  [k: string]: unknown;
}
interface Version {
  version: number;
  editor: { name: string } | null;
  dateCreated: string;
  changedFields: string[];
  document?: { name: string };
}

describe.skipIf(!testDatabaseUrl)('recipe history API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const create = async (): Promise<Recipe> =>
    (await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as Recipe;
  const get = async (id: string): Promise<Recipe> =>
    (await (await api.call('GET', `/recipes/${id}`, ann)).json()) as Recipe;
  const history = async (id: string): Promise<Version[]> =>
    (await (await api.call('GET', `/recipes/${id}/versions`, ann)).json()) as Version[];
  /** The edit body for a recipe as the API returned it: what an editor that changed nothing sends. */
  const resend = (r: Recipe, over: Record<string, unknown> = {}): Record<string, unknown> => {
    const body: Record<string, unknown> = { version: r.version };
    for (const k of Object.keys(recipeBody())) body[k] = r[k];
    return { ...body, ...over };
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('create writes v1 and each meaningful edit the next, newest first with editor, time and changes', async () => {
    const r = await create();
    await api.call('PUT', `/recipes/${r.id}`, ann, resend(r, { name: 'Soup 2', notes: 'Better next day.' }));
    const v = await history(r.id);
    expect(v.map((x) => [x.version, x.editor, x.changedFields])).toEqual([
      [2, { name: 'Ann' }, ['name', 'notes']],
      [1, { name: 'Ann' }, []],
    ]);
    expect(Number.isNaN(Date.parse(v[0]?.dateCreated ?? ''))).toBe(false);
  });

  test('a save that changes nothing writes nothing, and a blank total time stays null', async () => {
    const r = await create();
    expect(r.totalTime).toBeNull();
    const res = await api.call('PUT', `/recipes/${r.id}`, ann, resend(r));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ version: 1, totalTime: null });
    expect((await history(r.id)).length).toBe(1);
  });

  test("the author's total time is kept when prep time changes", async () => {
    const r = (await (await api.call('POST', '/recipes', ann, recipeBody({ totalTime: 'PT30M' }))).json()) as Recipe;
    const res = await api.call('PUT', `/recipes/${r.id}`, ann, resend(r, { prepTime: 'PT15M' }));
    expect(await res.json()).toMatchObject({ prepTime: 'PT15M', totalTime: 'PT30M', version: 2 });
  });

  test('a prior version opens read-only with its snapshot', async () => {
    const r = await create();
    await api.call('PUT', `/recipes/${r.id}`, ann, resend(r, { name: 'Renamed' }));
    const res = await api.call('GET', `/recipes/${r.id}/versions/1`, ann);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Version).document?.name).toBe('Lentil soup');
    expect((await api.call('GET', `/recipes/${r.id}/versions/9`, ann)).status).toBe(404);
    expect((await api.call('GET', `/recipes/${r.id}/versions/one`, ann)).status).toBe(400);
    expect((await api.call('GET', `/recipes/${r.id}/versions/99999999999`, ann)).status).toBe(400);
  });

  test('history is owner only, even for a shared recipe', async () => {
    const r = await create();
    await t.pool.query("update recipes set visibility = 'public', image = 'm' where id = $1", [r.id]);
    for (const path of [`/recipes/${r.id}/versions`, `/recipes/${r.id}/versions/1`]) {
      expect((await api.call('GET', path, bob)).status).toBe(404);
      expect((await api.call('GET', path)).status).toBe(401);
    }
  });

  test('two edits from the same version: one wins, the other 409, numbers gap-free', async () => {
    const r = await create();
    const results = await Promise.all(
      ['A', 'B'].map((name) => api.call('PUT', `/recipes/${r.id}`, ann, resend(r, { name }))),
    );
    expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await history(r.id)).map((x) => x.version)).toEqual([2, 1]);
    expect((await get(r.id)).version).toBe(2);
  });

  test('there is no way to change or delete history', async () => {
    const r = await create();
    for (const method of ['PUT', 'PATCH', 'DELETE', 'POST']) {
      const res = await api.call(method, `/recipes/${r.id}/versions/1`, ann, method === 'DELETE' ? undefined : {});
      expect(res.status).toBe(404);
    }
    expect((await api.call('DELETE', `/recipes/${r.id}/versions`, ann)).status).toBe(404);
    expect((await history(r.id)).map((x) => x.version)).toEqual([1]);
  });
});
