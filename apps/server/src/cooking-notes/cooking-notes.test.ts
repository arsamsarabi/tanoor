import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { DOCUMENT_FIELDS } from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

describe.skipIf(!testDatabaseUrl)('cooking notes API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let priv = '';
  let pub = '';

  const note = (id: string, cookie: string): Promise<Response> =>
    api.call('GET', `/recipes/${id}/cooking-note`, cookie);
  const save = (id: string, cookie: string, text: string): Promise<Response> =>
    api.call('PUT', `/recipes/${id}/cooking-note`, cookie, { text });
  const count = async (id: string, table: string): Promise<number> =>
    Number((await t.pool.query(`select count(*) from ${table} where recipe_id = $1`, [id])).rows[0].count);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    const make = async (): Promise<string> =>
      ((await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as { id: string }).id;
    priv = await make();
    pub = await make();
    const cover = await api.readyPhoto(ann);
    const body = (await (await api.call('GET', `/recipes/${pub}`, ann)).json()) as Record<string, unknown>;
    expect(
      (
        await api.call('PUT', `/recipes/${pub}`, ann, {
          ...Object.fromEntries(DOCUMENT_FIELDS.map((k) => [k, body[k]])),
          image: cover,
          version: body.version,
        })
      ).status,
    ).toBe(200);
    expect((await api.call('PUT', `/recipes/${pub}/visibility`, ann, { visibility: 'public' })).status).toBe(200);
  });
  afterAll(() => t.drop());

  test('a note starts empty, saves, reloads and can be cleared', async () => {
    expect(await (await note(priv, ann)).json()).toEqual({ text: '', dateModified: null });
    const saved = (await (await save(priv, ann, 'Less salt next time.')).json()) as { text: string };
    expect(saved.text).toBe('Less salt next time.');
    expect(((await (await note(priv, ann)).json()) as { text: string }).text).toBe('Less salt next time.');
    expect(await (await save(priv, ann, '')).json()).toEqual({ text: '', dateModified: null });
    expect(await count(priv, 'cooking_notes')).toBe(0);
  });

  test("another user can't read, write or probe a Private recipe's note", async () => {
    await save(priv, ann, 'mine');
    expect((await note(priv, bob)).status).toBe(404);
    expect((await save(priv, bob, 'sneaky')).status).toBe(404);
    expect(((await (await note(priv, ann)).json()) as { text: string }).text).toBe('mine');
    expect((await note(crypto.randomUUID(), ann)).status).toBe(404);
  });

  test("on a Public recipe each cook has their own note and never sees the other's", async () => {
    await save(pub, ann, 'Ann note');
    expect(((await (await note(pub, bob)).json()) as { text: string }).text).toBe('');
    await save(pub, bob, 'Bob note');
    expect(((await (await note(pub, ann)).json()) as { text: string }).text).toBe('Ann note');
    expect(((await (await note(pub, bob)).json()) as { text: string }).text).toBe('Bob note');
  });

  test('signed-out callers are refused; a note over 10 000 characters is a 400', async () => {
    expect((await note(pub, '')).status).toBe(401);
    expect((await save(pub, '', 'x')).status).toBe(401);
    expect((await save(pub, ann, 'x'.repeat(10_001))).status).toBe(400);
    expect((await api.call('PUT', `/recipes/${pub}/cooking-note`, ann, { text: 'x', userId: 'bob' })).status).toBe(400);
  });

  test('saving a note writes no recipe version and leaves dateModified alone', async () => {
    const before = (await t.pool.query('select version, date_modified from recipes where id = $1', [pub])).rows[0];
    const versions = await count(pub, 'recipe_versions');
    await save(pub, ann, 'Another');
    expect((await t.pool.query('select version, date_modified from recipes where id = $1', [pub])).rows[0]).toEqual(
      before,
    );
    expect(await count(pub, 'recipe_versions')).toBe(versions);
  });

  test('deleting the recipe removes its notes', async () => {
    await api.call('DELETE', `/recipes/${priv}`, ann);
    expect(await count(priv, 'cooking_notes')).toBe(0);
  });
});
