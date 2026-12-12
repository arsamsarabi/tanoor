import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { DOCUMENT_FIELDS } from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { PHOTO_UNAVAILABLE } from './recipes-service';

interface Step {
  id: string;
  text: string;
  image: string | null;
}
interface Recipe {
  id: string;
  version: number;
  image: string | null;
  gallery: string[];
  recipeInstructions: { name: string | null; itemListElement: Step[] }[];
}

describe.skipIf(!testDatabaseUrl)('photos in recipe saves', () => {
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

  const create = async (over: Record<string, unknown> = {}, cookie = ann): Promise<Response> =>
    api.call('POST', '/recipes', cookie, recipeBody(over));
  const json = async (res: Response): Promise<Recipe> => (await res.json()) as Recipe;
  /** The recipe's own document with `over` applied, as the editor sends it. */
  const save = (r: Recipe, over: Record<string, unknown> = {}, cookie = ann): Promise<Response> =>
    api.call('PUT', `/recipes/${r.id}`, cookie, {
      ...Object.fromEntries(DOCUMENT_FIELDS.map((k) => [k, (r as unknown as Record<string, unknown>)[k]])),
      ...over,
      version: r.version,
    });
  const recipeOf = async (asset: string): Promise<string | null> =>
    (await t.pool.query('select recipe_id from media_assets where id = $1', [asset])).rows[0]?.recipe_id ?? null;
  const changes = async (id: string): Promise<string[][]> =>
    (
      await t.pool.query('select changed_fields from recipe_versions where recipe_id = $1 order by version', [id])
    ).rows.map((r) => r.changed_fields);

  test('a new recipe can start with photos, which attach to it', async () => {
    const [cover, extra] = [await api.readyPhoto(ann), await api.readyPhoto(ann)];
    const res = await create({ image: cover, gallery: [extra] });
    expect(res.status).toBe(201);
    const r = await json(res);
    expect([r.image, r.gallery]).toEqual([cover, [extra]]);
    expect([await recipeOf(cover), await recipeOf(extra)]).toEqual([r.id, r.id]);
  });

  test('adding a cover writes a version naming image; an untouched save writes nothing', async () => {
    const r = await json(await create());
    const cover = await api.readyPhoto(ann);
    const saved = await json(await save(r, { image: cover }));
    expect(saved.version).toBe(2);
    expect(await recipeOf(cover)).toBe(r.id);
    expect((await json(await save(saved))).version).toBe(2);
    expect(await changes(r.id)).toEqual([[], ['image']]);
  });

  test("someone else's photo, or one on another recipe, is refused and nothing is saved", async () => {
    const r = await json(await create());
    const bobs = await api.readyPhoto(bob);
    const res = await save(r, { image: bobs });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: PHOTO_UNAVAILABLE });
    expect(await recipeOf(bobs)).toBeNull();

    const used = await api.readyPhoto(ann);
    await json(await create({ gallery: [used] }));
    expect((await save(r, { gallery: [used] })).status).toBe(400);
    expect((await create({ image: crypto.randomUUID() })).status).toBe(400);
    expect(await changes(r.id)).toEqual([[]]);
  });

  test('a step photo stays with its step when the steps are reordered', async () => {
    const photo = await api.readyPhoto(ann);
    const [a, b] = [crypto.randomUUID(), crypto.randomUUID()];
    const steps = (first: Step, second: Step): unknown => [{ name: null, itemListElement: [first, second] }];
    const one = { id: a, text: 'Chop.', image: photo };
    const two = { id: b, text: 'Fry.', image: null };
    const r = await json(await create({ recipeInstructions: steps(one, two) }));
    const moved = await json(await save(r, { recipeInstructions: steps(two, one) }));
    expect(moved.recipeInstructions[0]?.itemListElement.map((s) => [s.id, s.image])).toEqual([
      [b, null],
      [a, photo],
    ]);
  });

  test('an adaptation of a recipe with photos has none', async () => {
    const [cover, step, extra] = [await api.readyPhoto(ann), await api.readyPhoto(ann), await api.readyPhoto(ann)];
    const r = await json(
      await create({
        image: cover,
        gallery: [extra],
        recipeInstructions: [
          { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Bake.', image: step }] },
        ],
      }),
    );
    await api.call('PUT', `/recipes/${r.id}/visibility`, ann, { visibility: 'public' });
    const copy = await json(await api.call('POST', `/recipes/${r.id}/adaptations`, bob));
    expect(copy.image).toBeNull();
    expect(copy.gallery).toEqual([]);
    expect(copy.recipeInstructions[0]?.itemListElement[0]?.image).toBeNull();
  });
});
