import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Recipe {
  id: string;
  name: string;
  version: number;
  visibility: string;
  image: string | null;
  isOwner: boolean;
  isBasedOn: { recipe: { id: string; name: string; author: { name: string } } | null } | null;
}

describe.skipIf(!testDatabaseUrl)('adapting a recipe', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';

  const create = async (cookie: string, over: Record<string, unknown> = {}): Promise<Recipe> =>
    (await (await api.call('POST', '/recipes', cookie, recipeBody(over))).json()) as Recipe;
  /** Shares one of Ann's recipes directly in the database, with a cover photo attached to it. */
  const share = async (id: string, visibility: string): Promise<void> => {
    const cover = await api.readyPhoto(ann);
    await t.pool.query('update media_assets set recipe_id = $2 where id = $1', [cover, id]);
    await t.pool.query('update recipes set visibility = $2, image = $3 where id = $1', [id, visibility, cover]);
  };
  const adapt = (id: string, cookie: string): Promise<Response> =>
    api.call('POST', `/recipes/${id}/adaptations`, cookie);
  const adapted = async (id: string, cookie: string): Promise<Recipe> => {
    const res = await adapt(id, cookie);
    expect(res.status).toBe(201);
    return (await res.json()) as Recipe;
  };
  const get = async (id: string, cookie = ''): Promise<Recipe> =>
    (await (await api.call('GET', `/recipes/${id}`, cookie)).json()) as Recipe;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  test('an adaptation is a new Private recipe of the adapter, linked to the original and its version', async () => {
    const original = await create(ann, { name: 'Dal' });
    await share(original.id, 'public');
    const copy = await adapted(original.id, bob);
    expect(copy).toMatchObject({
      name: 'Dal',
      visibility: 'private',
      version: 1,
      image: null,
      isOwner: true,
      isBasedOn: { recipe: { id: original.id, name: 'Dal', author: { name: 'Ann' } } },
    });
    const { rows } = await t.pool.query(
      `select c.parent_recipe_id, v.recipe_id, v.version, u.name as owner
       from recipes c join recipe_versions v on v.id = c.adapted_from_version_id join users u on u.id = c.owner_user_id
       where c.id = $1`,
      [copy.id],
    );
    expect(rows[0]).toEqual({ parent_recipe_id: original.id, recipe_id: original.id, version: 1, owner: 'Bob' });
  });

  test('you may adapt your own recipe', async () => {
    const mine = await create(ann);
    expect((await adapted(mine.id, ann)).isBasedOn?.recipe?.id).toBe(mine.id);
  });

  test('editing either leaves the other alone', async () => {
    const original = await create(ann, { name: 'Stew' });
    await share(original.id, 'public');
    const copy = await adapted(original.id, bob);
    await api.call('PUT', `/recipes/${copy.id}`, bob, { ...recipeBody({ name: 'Bob stew' }), version: 1 });
    await api.call('PUT', `/recipes/${original.id}`, ann, {
      ...recipeBody({ name: 'Ann stew', image: (await get(original.id, ann)).image }),
      version: 1,
    });
    expect((await get(original.id, ann)).name).toBe('Ann stew');
    expect((await get(copy.id, bob)).name).toBe('Bob stew');
  });

  test('only recipes you can read can be adapted', async () => {
    const secret = await create(ann);
    expect((await adapt(secret.id, bob)).status).toBe(404);
    expect((await adapt(secret.id, '')).status).toBe(401);
    expect((await adapt(crypto.randomUUID(), bob)).status).toBe(404);
    expect((await adapt('not-a-uuid', bob)).status).toBe(400);
    await share(secret.id, 'unlisted');
    expect((await adapt(secret.id, bob)).status).toBe(201);
  });

  test('adaptations chain across generations', async () => {
    const a = await create(ann, { name: 'A' });
    await share(a.id, 'public');
    const b = await adapted(a.id, bob);
    await share(b.id, 'public');
    const c = await adapted(b.id, ann);
    expect(c.isBasedOn?.recipe?.id).toBe(b.id);
    expect((await get(b.id)).isBasedOn?.recipe?.id).toBe(a.id);
  });

  test('an original that is gone, Private or Unlisted shows as unavailable without its name', async () => {
    const original = await create(ann, { name: 'Secret dal' });
    await share(original.id, 'unlisted');
    const copy = await adapted(original.id, bob);
    expect(copy.isBasedOn).toEqual({ recipe: null });
    // Its owner may still see the link.
    await share(copy.id, 'public');
    expect((await get(copy.id, ann)).isBasedOn?.recipe?.name).toBe('Secret dal');
    await t.pool.query("update recipes set visibility = 'private' where id = $1", [original.id]);
    expect((await get(copy.id)).isBasedOn).toEqual({ recipe: null });
    await api.call('DELETE', `/recipes/${original.id}`, ann);
    expect((await get(copy.id, ann)).isBasedOn).toEqual({ recipe: null });
    expect((await get(copy.id, bob)).isBasedOn).toEqual({ recipe: null });
  });

  test('a plain create cannot claim a parent', async () => {
    const original = await create(ann);
    const res = await api.call('POST', '/recipes', bob, { ...recipeBody(), parentRecipeId: original.id });
    expect(res.status).toBe(400);
  });
});
