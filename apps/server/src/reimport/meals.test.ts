import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import { collect, gunzip, readTar, type TarFile, tarChunks } from '@tanoor/core/archive';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { MEAL_PLAN_LIMITS } from '@/meal-plan/schemas';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { createImporter } from './import-service';
import type { ImportResult } from './schemas';

type Result = z.infer<typeof ImportResult>;

/** The export with its meals replaced. */
async function withMeals(
  file: Uint8Array,
  change: (meals: Record<string, unknown>[]) => unknown[],
): Promise<Uint8Array> {
  async function* once(): AsyncGenerator<Uint8Array> {
    yield file;
  }
  const files: TarFile[] = [];
  for await (const e of readTar(gunzip(once()))) {
    let body = await collect(e.body, 1 << 30);
    if (e.name === 'meal-plan.json') {
      body = new TextEncoder().encode(JSON.stringify(change(JSON.parse(new TextDecoder().decode(body)))));
    }
    files.push({ name: e.name, size: body.length, body });
  }
  return Bun.gzipSync(new Uint8Array(await collect(tarChunks(files), 1 << 30)));
}

describe.skipIf(!testDatabaseUrl)('re-import of the meal plan', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let file: Uint8Array;
  let soupId = '';
  let bobPrivate = '';
  let home = '';

  const json = async <T>(res: Promise<Response>): Promise<T> => (await (await res).json()) as T;
  const make = async (cookie: string, path: string, body: object): Promise<string> =>
    (await json<{ id: string }>(api.call('POST', path, cookie, body))).id;
  const meal = (cookie: string, over: object): Promise<string> =>
    make(cookie, '/meal-plan/entries', { startDate: '2027-01-04', mealSlot: 'dinner', ...over });
  const userId = async (cookie: string): Promise<string> =>
    (await json<{ user: { id: string } }>(api.call('GET', '/auth/get-session', cookie))).user.id;
  const run = async (cookie: string, body: Uint8Array): Promise<Result> =>
    createImporter({ db: t.db, media: { storage: api.storage, enqueueVariants: async () => {} } }).run(
      new Response(body as Uint8Array<ArrayBuffer>).body,
      body.length,
      await userId(cookie),
      false,
    );
  const download = async (cookie: string): Promise<Uint8Array> =>
    new Uint8Array(await (await api.call('GET', '/me/export', cookie)).arrayBuffer());
  const rows = async (cookie: string): Promise<Record<string, unknown>[]> =>
    (
      await t.pool.query(
        'select name, recipe_id, household_id, start_date::text, recipe_yield, description, date_created from meal_plan_entries where owner_user_id = $1 order by start_date, name',
        [await userId(cookie)],
      )
    ).rows;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    soupId = await make(ann, '/recipes', recipeBody({ name: 'Soup' }));
    bobPrivate = await make(bob, '/recipes', recipeBody({ name: 'Bob secret' }));
    home = await make(ann, '/households', { name: 'Home' });
    await meal(ann, { recipeId: soupId, recipeYield: 3, description: 'Double the bread' });
    await meal(ann, { name: 'Toast', mealSlot: 'breakfast' });
    await meal(ann, { name: 'Toast', mealSlot: 'breakfast' });
    await meal(ann, { name: 'Household pizza', householdId: home });
    await meal(bob, { name: 'BOBS MEAL' });
    file = await download(ann);
  });
  afterAll(() => t.drop());

  test('into the account it came from, every meal is already there, renamed or moved too', async () => {
    const before = await rows(ann);
    expect((await run(ann, file)).meals).toEqual({ added: 0, alreadyThere: 3, namedOnly: 0, skipped: [] });
    expect(await rows(ann)).toEqual(before);
    await t.pool.query("update meal_plan_entries set name = 'Renamed', start_date = '2027-02-01' where name = 'Soup'");
    expect((await run(ann, file)).meals.added).toBe(0);
    await t.pool.query('update meal_plan_entries set owner_user_id = null, household_id = $1 where name = $2', [
      home,
      'Renamed',
    ]);
    expect((await run(ann, file)).meals).toMatchObject({ added: 0, alreadyThere: 3 });
  });

  test('into another account: its own plan, linked to the recipe it added, and no twin there or back home', async () => {
    const cat = await api.signUp('Cat');
    const first = await run(cat, file);
    expect(first.meals).toEqual({ added: 3, alreadyThere: 0, namedOnly: 0, skipped: [] });
    const soup = first.recipes.added[0]?.id;
    const mine = await rows(cat);
    expect(mine.map((r) => [r.name, r.recipe_id, r.household_id])).toEqual([
      ['Soup', soup, null],
      ['Toast', null, null],
      ['Toast', null, null],
    ]);
    expect(mine[0]).toMatchObject({ start_date: '2027-01-04', recipe_yield: 3, description: 'Double the bread' });
    expect((await run(cat, file)).meals).toMatchObject({ added: 0, alreadyThere: 3 });
    const fromCat = await download(cat);
    const dee = await api.signUp('Dee');
    await run(dee, fromCat);
    expect((await run(dee, file)).meals.added).toBe(0);
  });

  test("another cook's private recipe is never linked: the meal keeps its name", async () => {
    const eve = await api.signUp('Eve');
    const hostile = await withMeals(file, () => [
      {
        startDate: '2027-03-01',
        startTime: '19:00',
        mealSlot: 'dinner',
        name: 'Guess',
        recipeId: bobPrivate,
        ownerUserId: 'someone else',
        householdId: home,
      },
    ]);
    expect((await run(eve, hostile)).meals).toMatchObject({ added: 1, namedOnly: 1 });
    expect(await rows(eve)).toEqual([expect.objectContaining({ name: 'Guess', recipe_id: null, household_id: null })]);
  });

  test('a file without ids is matched by day, time, slot and name, one for one', async () => {
    const fay = await api.signUp('Fay');
    const old = await withMeals(file, (meals) => meals.map(({ id, identifier, ...m }) => m));
    expect((await run(fay, old)).meals).toMatchObject({ added: 3, alreadyThere: 0 });
    expect((await run(fay, old)).meals).toMatchObject({ added: 0, alreadyThere: 3 });
  });

  test('a full day takes what fits and lists the rest, with what could not be read', async () => {
    const gus = await api.signUp('Gus');
    for (let i = 0; i < MEAL_PLAN_LIMITS.perDay - 1; i++) await meal(gus, { name: `Snack ${i}` });
    const entry = (name: string, over: object = {}): object => ({
      id: crypto.randomUUID(),
      startDate: '2027-01-04',
      startTime: '19:00',
      mealSlot: 'dinner',
      name,
      ...over,
    });
    const twice = entry('Twice', { startDate: '2027-01-05' });
    const crafted = await withMeals(file, () => [
      entry('Fits'),
      entry('Over'),
      entry('Bad day', { startDate: '2027-02-30' }),
      twice,
      twice,
      'nonsense',
    ]);
    expect((await run(gus, crafted)).meals).toEqual({
      added: 2,
      alreadyThere: 0,
      namedOnly: 0,
      skipped: [
        { name: 'Bad day', startDate: null, reason: 'unreadable' },
        { name: 'Twice', startDate: '2027-01-05', reason: 'duplicate' },
        { name: 'Unnamed', startDate: null, reason: 'unreadable' },
        { name: 'Over', startDate: '2027-01-04', reason: 'dayFull' },
      ],
    });
  });

  test('imported meals are not a choice of plan: the default stays', async () => {
    const hal = await api.signUp('Hal');
    const theirs = await make(hal, '/households', { name: 'Flat' });
    await meal(hal, { name: 'Ours', householdId: theirs });
    await run(hal, file);
    const settings = await json<{ defaultHouseholdId: string | null }>(api.call('GET', '/meal-plan/settings', hal));
    expect(settings.defaultHouseholdId).toBe(theirs);
  });
});
