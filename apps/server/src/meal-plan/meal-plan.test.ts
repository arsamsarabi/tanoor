import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { MEAL_PLAN_LIMITS } from './schemas';

interface Meal {
  id: string;
  household: { id: string; name: string } | null;
  canEdit: boolean;
  startDate: string;
  startTime: string;
  mealSlot: string;
  name: string;
  workFeatured: { id: string; name: string } | null;
  recipeYield: number | null;
  description: string | null;
  version: number;
}

describe.skipIf(!testDatabaseUrl)('meal plan', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let vic = '';
  let eve = '';
  let home = '';
  let annsSoup = '';

  const week = async (cookie: string, from = '2027-01-04', to = '2027-01-10'): Promise<Meal[]> =>
    (await (await api.call('GET', `/meal-plan?from=${from}&to=${to}`, cookie)).json()) as Meal[];
  const add = async (cookie: string, body: Record<string, unknown>): Promise<Response> =>
    api.call('POST', '/meal-plan/entries', cookie, { startDate: '2027-01-04', mealSlot: 'dinner', ...body });
  const added = async (cookie: string, body: Record<string, unknown>): Promise<Meal> => {
    const res = await add(cookie, body);
    expect(res.status).toBe(201);
    return (await res.json()) as Meal;
  };
  const settings = async (cookie: string): Promise<{ defaultHouseholdId: string | null }> =>
    (await (await api.call('GET', '/meal-plan/settings', cookie)).json()) as { defaultHouseholdId: string | null };
  const join = async (cookie: string, roleName: string): Promise<void> => {
    const made = await api.call('POST', `/households/${home}/invites`, ann, { roleName });
    const { code } = (await made.json()) as { code: string };
    expect((await api.call('POST', '/household-invites/accept', cookie, { code })).status).toBe(200);
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    [ann, bob, vic, eve] = [
      await api.signUp('Ann'),
      await api.signUp('Bob'),
      await api.signUp('Vic'),
      await api.signUp('Eve'),
    ];
    home = ((await (await api.call('POST', '/households', ann, { name: 'Home' })).json()) as { id: string }).id;
    await join(bob, 'member');
    await join(vic, 'viewer');
    const soup = await api.call('POST', '/recipes', ann, recipeBody({ name: 'Secret soup' }));
    annsSoup = ((await soup.json()) as { id: string }).id;
  });
  afterAll(() => t.drop());

  test('a meal is personal by default, takes the slot’s time and the recipe’s name, and can be changed', async () => {
    const meal = await added(ann, { recipeId: annsSoup, recipeYield: 2 });
    expect(meal).toMatchObject({
      household: null,
      startTime: '19:00',
      name: 'Secret soup',
      workFeatured: { id: annsSoup, name: 'Secret soup' },
      recipeYield: 2,
      version: 1,
      canEdit: true,
    });
    const url = `/meal-plan/entries/${meal.id}`;
    const changed = await api.call('PATCH', url, ann, { version: 1, name: 'Soup night', startTime: '20:15' });
    // Renaming keeps the recipe.
    expect(await changed.json()).toMatchObject({ name: 'Soup night', startTime: '20:15', version: 2 });
    expect((await week(ann))[0]?.workFeatured?.id).toBe(annsSoup);
    // A stale write is refused and changes nothing.
    expect((await api.call('PATCH', url, ann, { version: 1, name: 'Lost' })).status).toBe(409);
    expect((await api.call('DELETE', `${url}?version=1`, ann)).status).toBe(409);
    expect((await week(ann))[0]?.name).toBe('Soup night');
    expect((await api.call('DELETE', `${url}?version=2`, ann)).status).toBe(204);
    expect(await week(ann)).toEqual([]);
  });

  test('signed out is 401 on every route', async () => {
    const id = crypto.randomUUID();
    for (const [method, path] of [
      ['GET', '/meal-plan?from=2027-01-04&to=2027-01-10'],
      ['POST', '/meal-plan/entries'],
      ['PATCH', `/meal-plan/entries/${id}`],
      ['DELETE', `/meal-plan/entries/${id}?version=1`],
      ['GET', '/meal-plan/settings'],
      ['PUT', '/meal-plan/settings'],
    ] as const) {
      expect((await api.call(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  test('another cook’s own meal is invisible and 404, and their Private recipe cannot be planned', async () => {
    const meal = await added(ann, { name: 'Leftovers' });
    expect(await week(eve)).toEqual([]);
    const url = `/meal-plan/entries/${meal.id}`;
    expect((await api.call('PATCH', url, eve, { version: 1, name: 'x' })).status).toBe(404);
    expect((await api.call('DELETE', `${url}?version=1`, eve)).status).toBe(404);
    expect((await add(eve, { recipeId: annsSoup })).status).toBe(404);
    const own = await added(eve, { name: 'Toast' });
    const swap = await api.call('PATCH', `/meal-plan/entries/${own.id}`, eve, { version: 1, recipeId: annsSoup });
    expect(swap.status).toBe(404);
  });

  test('a household’s plan: members edit, viewers read, outsiders get nothing', async () => {
    const meal = await added(ann, { householdId: home, recipeId: annsSoup });
    const url = `/meal-plan/entries/${meal.id}`;
    // Bob is shown the name, but no link to Ann's Private recipe.
    expect((await week(bob))[0]).toMatchObject({
      household: { id: home, name: 'Home' },
      name: 'Secret soup',
      workFeatured: null,
      canEdit: true,
    });
    const byBob = await api.call('PATCH', url, bob, { version: 1, description: 'Bring bread' });
    expect(await byBob.json()).toMatchObject({ description: 'Bring bread', workFeatured: null, version: 2 });
    // Once Ann shares the recipe, Bob gets the link.
    expect((await api.call('PUT', `/households/${home}/grants/recipe/${annsSoup}`, ann, {})).status).toBeLessThan(300);
    expect((await week(bob))[0]?.workFeatured?.id).toBe(annsSoup);

    expect((await week(vic))[0]).toMatchObject({ canEdit: false });
    expect((await api.call('PATCH', url, vic, { version: 2, name: 'x' })).status).toBe(403);
    expect((await api.call('DELETE', `${url}?version=2`, vic)).status).toBe(403);
    expect((await add(vic, { householdId: home, name: 'x' })).status).toBe(403);
    // A viewer may plan for themselves, but not move the household's meal there.
    expect((await api.call('PATCH', url, vic, { version: 2, householdId: null })).status).toBe(403);

    expect((await week(eve)).filter((m) => m.household)).toEqual([]);
    expect((await api.call('PATCH', url, eve, { version: 2, name: 'x' })).status).toBe(404);
    expect((await add(eve, { householdId: home, name: 'x' })).status).toBe(404);
  });

  test('an Unlisted recipe’s link is never passed on through a household', async () => {
    const made = await api.call('POST', '/recipes', ann, recipeBody({ name: 'By link only' }));
    const id = ((await made.json()) as { id: string }).id;
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'unlisted' });
    // Bob has the link, plans it for the household and for himself.
    const day = '2027-04-01';
    const shared = await added(bob, { householdId: home, recipeId: id, startDate: day });
    const own = await added(bob, { recipeId: id, startDate: day });
    expect([shared.workFeatured, own.workFeatured?.id]).toEqual([null, id]);
    expect((await week(vic, day, day))[0]?.workFeatured).toBeNull();
    expect((await week(ann, day, day))[0]?.workFeatured?.id).toBe(id);
    // Moving the household's meal to your own plan gives no link either, unless you chose the recipe.
    const moved = await api.call('PATCH', `/meal-plan/entries/${shared.id}`, ann, { version: 1, householdId: null });
    expect(((await moved.json()) as Meal).workFeatured?.id).toBe(id);
    const again = await added(bob, { householdId: home, recipeId: id, startDate: '2027-04-02' });
    await join(eve, 'member');
    const taken = await api.call('PATCH', `/meal-plan/entries/${again.id}`, eve, { version: 1, householdId: null });
    expect(((await taken.json()) as Meal).workFeatured).toBeNull();
    const { member: members } = (await (await api.call('GET', `/households/${home}`, ann)).json()) as {
      member: { id: string; name: string }[];
    };
    const eveId = members.find((m) => m.name === 'Eve')?.id;
    expect((await api.call('DELETE', `/households/${home}/members/${eveId}`, eve)).status).toBe(204);
  });

  test('a new meal defaults to the plan last added to, and a meal can move between plans', async () => {
    expect((await settings(bob)).defaultHouseholdId).toBeNull();
    const meal = await added(bob, { householdId: home, name: 'Curry', startDate: '2027-02-01' });
    expect((await settings(bob)).defaultHouseholdId).toBe(home);
    const moved = await api.call('PATCH', `/meal-plan/entries/${meal.id}`, bob, { version: 1, householdId: null });
    expect(await moved.json()).toMatchObject({ household: null });
    expect((await week(ann, '2027-02-01', '2027-02-01')).length).toBe(0);
    await added(bob, { name: 'Just me', startDate: '2027-02-02' });
    expect((await settings(bob)).defaultHouseholdId).toBeNull();
  });

  test('your meal times apply to new meals and never move planned ones', async () => {
    const before = await added(ann, { mealSlot: 'lunch', name: 'Soup', startDate: '2027-03-01' });
    const slots = [
      { slot: 'breakfast', time: '07:00', shown: true },
      { slot: 'lunch', time: '13:00', shown: true },
      { slot: 'snack', time: '16:00', shown: true },
      { slot: 'dinner', time: '18:30', shown: false },
    ];
    expect((await api.call('PUT', '/meal-plan/settings', ann, { slots })).status).toBe(200);
    const after = await added(ann, { mealSlot: 'lunch', name: 'Salad', startDate: '2027-03-01' });
    expect([before.startTime, after.startTime]).toEqual(['12:30', '13:00']);
    const hidden = slots.map((s) => ({ ...s, shown: false }));
    expect((await api.call('PUT', '/meal-plan/settings', ann, { slots: hidden })).status).toBe(400);
    const twice = [slots[0], slots[0], slots[2], slots[3]];
    expect((await api.call('PUT', '/meal-plan/settings', ann, { slots: twice })).status).toBe(400);
  });

  test('bad input is refused: range, dates, times, a meal with neither name nor recipe, a full day', async () => {
    for (const q of [
      'from=2027-01-01&to=2027-03-04',
      'from=2027-01-02&to=2027-01-01',
      'from=2027-02-30&to=2027-03-01',
    ]) {
      expect((await api.call('GET', `/meal-plan?${q}`, ann)).status, q).toBe(400);
    }
    expect((await add(ann, {})).status).toBe(400);
    expect((await add(ann, { name: 'x', startTime: '24:00' })).status).toBe(400);
    expect((await add(ann, { name: 'x', startDate: '2027-13-01' })).status).toBe(400);
    for (let i = 0; i < MEAL_PLAN_LIMITS.perDay; i++) await added(eve, { name: `m${i}`, startDate: '2027-05-05' });
    expect((await add(eve, { name: 'one more', startDate: '2027-05-05' })).status).toBe(400);
  });

  test('a deleted recipe leaves the meal by name; a deleted household takes its plan', async () => {
    const soup = await api.call('POST', '/recipes', ann, recipeBody({ name: 'Short-lived' }));
    const id = ((await soup.json()) as { id: string }).id;
    await added(ann, { recipeId: id, startDate: '2027-06-01' });
    await added(ann, { householdId: home, name: 'Ours', startDate: '2027-06-01' });
    expect((await api.call('DELETE', `/recipes/${id}`, ann)).status).toBe(204);
    const meals = await week(ann, '2027-06-01', '2027-06-01');
    expect(meals.map((m) => [m.name, m.workFeatured])).toEqual([
      ['Short-lived', null],
      ['Ours', null],
    ]);
    expect((await api.call('DELETE', `/households/${home}`, ann)).status).toBe(204);
    expect((await week(ann, '2027-06-01', '2027-06-01')).map((m) => m.name)).toEqual(['Short-lived']);
  });
});
