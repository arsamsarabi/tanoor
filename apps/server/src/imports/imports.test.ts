import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { gunzipSync } from 'node:zlib';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Recipe {
  id: string;
  version: number;
  isBasedOnUrl: string | null;
  unverifiedFields: string[];
  unparsedIngredientIds: string[];
  [k: string]: unknown;
}

const SOURCE = 'https://example.com/soup';

describe.skipIf(!testDatabaseUrl)('imports', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  const json = async <T>(res: Response | Promise<Response>): Promise<T> => (await (await res).json()) as T;
  const ask = (cookie: string, url: string): Promise<Response> => api.call('POST', '/imports', cookie, { url });
  const get = (id: string, cookie = ann): Promise<Recipe> => json(api.call('GET', `/recipes/${id}`, cookie));

  /** A recipe as the worker leaves it after a website import. */
  const imported = async (): Promise<string> => {
    const created = await json<Recipe>(api.call('POST', '/recipes', ann, recipeBody()));
    const items = (created.recipeIngredient as { items: { id: string }[] }[])[0]?.items ?? [];
    await t.pool.query(
      'update recipes set is_based_on_url = $2, unverified_fields = $3, unparsed_ingredient_ids = $4 where id = $1',
      [created.id, SOURCE, ['name', 'recipeIngredient', 'recipeInstructions'], items.map((i) => i.id)],
    );
    return created.id;
  };

  const body = (r: Recipe, over: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...Object.fromEntries(Object.keys(recipeBody()).map((k) => [k, r[k]])),
    version: r.version,
    ...over,
  });

  test('asking enqueues one job per open address, and only the owner sees it', async () => {
    const res = await ask(ann, SOURCE);
    expect(res.status).toBe(202);
    const first = await json<{ id: string; state: string }>(res);
    expect(first).toMatchObject({ state: 'pending', url: SOURCE, failure: null, recipeId: null });
    expect((await json<{ id: string }>(ask(ann, SOURCE))).id).toBe(first.id);
    expect(api.imports).toEqual([first.id]);
    expect((await json<unknown[]>(api.call('GET', '/imports', ann))).length).toBe(1);
    expect(await json<unknown[]>(api.call('GET', '/imports', bob))).toEqual([]);
    expect((await api.call('GET', `/imports/${first.id}`, bob)).status).toBe(404);
    expect((await api.call('GET', '/imports')).status).toBe(401);
    expect((await ask('', SOURCE)).status).toBe(401);
  });

  test('three unfinished imports at most, also when asked at once; a lost one is closed', async () => {
    const cat = await api.signUp('Cat');
    const same = 'https://example.com/twice';
    const [a, b] = await Promise.all([ask(cat, same), ask(cat, same)]);
    expect((await json<{ id: string }>(a)).id).toBe((await json<{ id: string }>(b)).id);
    const statuses = await Promise.all([1, 2, 3].map(async (n) => (await ask(cat, `${same}/${n}`)).status));
    expect(statuses.sort()).toEqual([202, 202, 429]);

    await t.pool.query("update recipe_imports set date_created = now() - interval '16 minutes'");
    const listed = await json<{ state: string; failure: string }[]>(api.call('GET', '/imports', cat));
    expect(listed.map((i) => [i.state, i.failure])).toEqual(Array(3).fill(['failed', 'unreachable']));
    expect((await ask(cat, same)).status).toBe(202);
  });

  test('only web addresses are accepted, and a failed enqueue leaves no row', async () => {
    for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'http://user:pw@example.com/']) {
      expect((await ask(bob, url)).status, url).toBe(400);
    }
    api.failNextEnqueue();
    expect((await ask(bob, 'https://example.com/lost')).status).toBe(500);
    expect(await json<unknown[]>(api.call('GET', '/imports', bob))).toEqual([]);
  });

  test('a new recipe may keep the address it was typed in from', async () => {
    const created = await json<Recipe>(api.call('POST', '/recipes', ann, recipeBody({ isBasedOnUrl: SOURCE })));
    expect(created).toMatchObject({ isBasedOnUrl: SOURCE, unverifiedFields: [] });
    const bad = await api.call('POST', '/recipes', ann, recipeBody({ isBasedOnUrl: 'javascript:alert(1)' }));
    expect(bad.status).toBe(400);
  });

  test('editing a field makes it the cook’s own; an untouched line stays flagged', async () => {
    const id = await imported();
    const before = await get(id);
    expect(before.unparsedIngredientIds).toHaveLength(1);
    const after = await json<Recipe>(api.call('PUT', `/recipes/${id}`, ann, body(before, { name: 'My soup' })));
    expect(after.unverifiedFields).toEqual(['recipeIngredient', 'recipeInstructions']);
    expect(after.unparsedIngredientIds).toEqual(before.unparsedIngredientIds);
    expect(after.isBasedOnUrl).toBe(SOURCE);

    const sections = after.recipeIngredient as { name: null; items: Record<string, unknown>[] }[];
    const edited = [{ name: null, items: sections[0]?.items.map((i) => ({ ...i, preparation: 'washed' })) }];
    const last = await json<Recipe>(api.call('PUT', `/recipes/${id}`, ann, body(after, { recipeIngredient: edited })));
    expect(last.unverifiedFields).toEqual(['recipeInstructions']);
    expect(last.unparsedIngredientIds).toEqual([]);
  });

  test('only the owner can mark it checked, it needs a step, and it writes no version', async () => {
    const id = await imported();
    expect((await api.call('POST', `/recipes/${id}/verify`, bob)).status).toBe(404);
    expect((await api.call('POST', `/recipes/${id}/verify`)).status).toBe(401);
    const checked = await json<Recipe>(api.call('POST', `/recipes/${id}/verify`, ann));
    expect(checked).toMatchObject({ unverifiedFields: [], unparsedIngredientIds: [], version: 1 });

    const stub = await json<Recipe>(api.call('POST', '/recipes', ann, recipeBody({ recipeInstructions: [] })));
    expect((await api.call('POST', `/recipes/${stub.id}/verify`, ann)).status).toBe(400);
  });

  test('others see the source but not the review state; an adaptation keeps both', async () => {
    const id = await imported();
    await t.pool.query("update recipes set visibility = 'unlisted' where id = $1", [id]);
    expect(await get(id, bob)).toMatchObject({ isBasedOnUrl: SOURCE, unverifiedFields: [], unparsedIngredientIds: [] });
    const copy = await json<Recipe>(api.call('POST', `/recipes/${id}/adaptations`, bob));
    expect(copy.isBasedOnUrl).toBe(SOURCE);
    expect(copy.unverifiedFields).toContain('recipeIngredient');
  });

  test('an account gets ten imports a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await ask(bob, `https://example.com/${i}`)).status);
      // Finished at once, so the cap on unfinished imports stays out of the way.
      await t.pool.query("update recipe_imports set state = 'ready'");
    }
    expect(statuses.slice(0, 6)).toEqual(Array(6).fill(202));
    expect(statuses.at(-1)).toBe(429);
  });

  // Last: a restore signs everyone out.
  test('export and backup carry the source and the review state', async () => {
    const id = await imported();
    const exported = new TextDecoder().decode(
      gunzipSync(new Uint8Array(await (await api.call('GET', '/me/export', ann)).arrayBuffer())),
    );
    expect(exported).toContain(`"isBasedOnUrl": "${SOURCE}"`);
    expect(exported).toContain(`"isBasedOn": "${SOURCE}"`);

    const [job] = await repo.listImports(t.db, (await repo.findRecipe(t.db, id))?.ownerUserId ?? '', 1);
    await repo.setImport(t.db, job?.id ?? '', { state: 'ready', recipeId: id });
    const archive = new Uint8Array(await (await api.call('GET', '/admin/backup', ann)).arrayBuffer());
    await t.pool.query('delete from recipes where id = $1', [id]);
    const restored = await api.app.request('/api/admin/restore', {
      method: 'POST',
      headers: { 'content-type': 'application/gzip', origin: 'http://localhost:3000', cookie: ann },
      body: archive,
    });
    expect(restored.status).toBe(200);
    expect((await repo.findRecipe(t.db, id))?.unverifiedFields).toContain('name');
    expect(await repo.findImport(t.db, job?.id ?? '')).toMatchObject({ state: 'ready', recipeId: id });
  });
});
