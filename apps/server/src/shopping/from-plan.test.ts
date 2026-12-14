import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { SHOPPING_LIMITS } from './schemas';

interface Line {
  name: string;
  quantity: { value: number } | null;
  unitText: string | null;
}
interface Made {
  listId: string | null;
  itemCount: number;
  onHand: Line[];
  optional: Line[];
  withoutIngredients: { name: string; startDate: string }[];
}

const item = (name: string, value: number | null, unitText: string | null, over = {}): Record<string, unknown> => ({
  id: crypto.randomUUID(),
  name,
  quantity: value === null ? null : { value },
  unitText,
  preparation: null,
  optional: false,
  alternatives: [],
  ...over,
});
const recipeOf = (name: string, items: Record<string, unknown>[], over = {}): Record<string, unknown> =>
  recipeBody({ name, recipeIngredient: [{ name: null, items }], ...over });

describe.skipIf(!testDatabaseUrl)('shopping list from the meal plan', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let eve = '';
  let home = '';
  let day = 0;

  /** Each test plans and shops its own day. */
  const nextDay = (): string => `2027-01-${String(++day).padStart(2, '0')}`;
  const recipe = async (cookie: string, body: Record<string, unknown>, visibility?: string): Promise<string> => {
    const { id } = (await (await api.call('POST', '/recipes', cookie, body)).json()) as { id: string };
    if (visibility) await api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility });
    return id;
  };
  const plan = async (cookie: string, startDate: string, body: Record<string, unknown>): Promise<void> => {
    const res = await api.call('POST', '/meal-plan/entries', cookie, { startDate, mealSlot: 'dinner', ...body });
    expect(res.status).toBe(201);
  };
  const generate = (cookie: string, from: string, over: Record<string, unknown> = {}): Promise<Response> =>
    api.call('POST', '/shopping-lists/from-plan', cookie, { name: 'Week', from, to: from, ...over });
  const made = async (cookie: string, from: string, over: Record<string, unknown> = {}): Promise<Made> => {
    const res = await generate(cookie, from, over);
    expect(res.status).toBe(201);
    return (await res.json()) as Made;
  };
  const itemsOf = async (cookie: string, listId: string | null): Promise<string[]> => {
    const res = await api.call('GET', `/shopping-lists/${listId}`, cookie);
    const { itemListElement } = (await res.json()) as { itemListElement: Line[] };
    return itemListElement.map((i) => [i.quantity?.value, i.unitText, i.name].filter((x) => x != null).join(' '));
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    [ann, bob, eve] = [await api.signUp('Ann'), await api.signUp('Bob'), await api.signUp('Eve')];
    home = ((await (await api.call('POST', '/households', ann, { name: 'Home' })).json()) as { id: string }).id;
    const invite = await api.call('POST', `/households/${home}/invites`, ann, { roleName: 'member' });
    const { code } = (await invite.json()) as { code: string };
    await api.call('POST', '/household-invites/accept', bob, { code });
  });
  afterAll(() => t.drop());

  test('merges across meals, scales to the servings planned, and keeps the order', async () => {
    const d = nextDay();
    const soup = await recipe(ann, recipeOf('Soup', [item('onion', 1, null), item('stock', 500, 'ml')]));
    const stew = await recipe(ann, recipeOf('Stew', [item('onions', 2, null), item('stock', 1, 'l')]));
    // Both recipes serve 4: the soup is cooked for 8, the stew as written.
    await plan(ann, d, { recipeId: soup, recipeYield: 8 });
    await plan(ann, d, { recipeId: stew });
    const out = await made(ann, d);
    expect(out).toMatchObject({ itemCount: 2, onHand: [], optional: [], withoutIngredients: [] });
    expect(await itemsOf(ann, out.listId)).toEqual(['4 onions', '2 l stock']);
  });

  test('pantry items and optional ingredients are left off and named', async () => {
    const d = nextDay();
    const pantry = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    await api.call('POST', `/shopping-lists/${pantry.id}/items`, ann, { name: 'Potatoes' });
    const id = await recipe(
      ann,
      recipeOf('Mash', [
        item('potato', 1, 'kg'),
        item('butter', 50, 'g', {
          alternatives: [{ name: 'olive oil', quantity: null, unitText: null, preparation: null }],
        }),
        item('chives', null, null, { optional: true }),
      ]),
    );
    await plan(ann, d, { recipeId: id });
    const out = await made(ann, d);
    // No date on what matches, so nothing to call expired.
    expect(out.onHand).toMatchObject([{ name: 'potato', expires: null }]);
    expect(out.optional.map((l) => l.name)).toEqual(['chives']);
    expect(await itemsOf(ann, out.listId)).toEqual(['50 g butter or olive oil']);
    await api.call('DELETE', `/shopping-lists/${pantry.id}`, ann);
  });

  test('what is left off carries the latest date of what matches, for the viewer to judge', async () => {
    const d = nextDay();
    const pantry = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    for (const expires of ['2001-01-01', '2001-02-03'])
      await api.call('POST', `/shopping-lists/${pantry.id}/items`, ann, { name: 'leek', expires });
    await plan(ann, d, { recipeId: await recipe(ann, recipeOf('Leeks', [item('leeks', 2, null)])) });
    expect((await made(ann, d)).onHand).toMatchObject([{ name: 'leeks', expires: '2001-02-03' }]);
    await api.call('DELETE', `/shopping-lists/${pantry.id}`, ann);
  });

  test('a household plan gives only the ingredients of recipes you may open, and says which meals gave none', async () => {
    const d = nextDay();
    const secret = await recipe(ann, recipeOf('Secret', [item('saffron', 1, null)]));
    const byLink = await recipe(ann, recipeOf('By link', [item('truffle', 1, null)]), 'unlisted');
    const open = await recipe(ann, recipeOf('Open', [item('rice', 200, 'g')]), 'public');
    await plan(ann, d, { householdId: home, recipeId: secret, name: 'Monday' });
    await plan(ann, d, { householdId: home, recipeId: byLink, name: 'Tuesday' });
    await plan(ann, d, { householdId: home, recipeId: open });
    await plan(ann, d, { householdId: home, name: 'Takeaway' });

    const out = await made(bob, d);
    expect(await itemsOf(bob, out.listId)).toEqual(['200 g rice']);
    // A recipe you may not open reads exactly like no recipe at all.
    expect(out.withoutIngredients.map((m) => m.name).sort()).toEqual(['Monday', 'Takeaway', 'Tuesday']);
    expect(JSON.stringify(out)).not.toMatch(/saffron|truffle|Secret|By link/);
    // Its owner gets them all.
    expect((await made(ann, d)).itemCount).toBe(3);
    // Outside the household the plan is not there, and naming it is a 404.
    expect(await made(eve, d)).toMatchObject({ listId: null, itemCount: 0, withoutIngredients: [] });
    expect((await generate(eve, d, { householdId: home })).status).toBe(404);
  });

  test('a hidden or deleted recipe gives nothing', async () => {
    const d = nextDay();
    const hidden = await recipe(ann, recipeOf('Hidden', [item('a', 1, null)]), 'public');
    const gone = await recipe(ann, recipeOf('Gone', [item('b', 1, null)]));
    await plan(bob, d, { recipeId: hidden });
    await plan(ann, d, { householdId: home, recipeId: gone });
    await t.db.execute(`update recipes set hidden_at = now() where id = '${hidden}'`);
    await api.call('DELETE', `/recipes/${gone}`, ann);
    const out = await made(bob, d);
    expect(out).toMatchObject({ listId: null, itemCount: 0 });
    expect(out.withoutIngredients).toHaveLength(2);
  });

  test('one plan can be shopped for on its own', async () => {
    const d = nextDay();
    const mine = await recipe(bob, recipeOf('Mine', [item('leek', 1, null)]));
    const ours = await recipe(ann, recipeOf('Ours', [item('lime', 1, null)]), 'public');
    await plan(bob, d, { recipeId: mine });
    await plan(bob, d, { householdId: home, recipeId: ours });
    expect(await itemsOf(bob, (await made(bob, d, { householdId: null })).listId)).toEqual(['1 leek']);
    expect(await itemsOf(bob, (await made(bob, d, { householdId: home })).listId)).toEqual(['1 lime']);
    expect((await made(bob, d)).itemCount).toBe(2);
  });

  test('refusals make no list at all', async () => {
    const d = nextDay();
    const count = async (): Promise<number> =>
      ((await (await api.call('GET', '/shopping-lists', eve)).json()) as unknown[]).length;
    expect((await generate(eve, d, { to: '2027-03-30' })).status).toBe(400);
    expect((await generate(eve, d, { to: '2026-01-01' })).status).toBe(400);
    expect((await api.call('POST', '/shopping-lists/from-plan', '', { name: 'x', from: d, to: d })).status).toBe(401);
    const many = (from: number): Record<string, unknown>[] =>
      Array.from({ length: 100 }, (_, i) => item(`thing ${from + i} x`, 1, null));
    for (let i = 0; i <= SHOPPING_LIMITS.items / 100; i++) {
      await plan(eve, d, { recipeId: await recipe(eve, recipeOf(`Big ${i}`, many(i * 100))) });
    }
    expect((await generate(eve, d)).status).toBe(400);
    expect(await count()).toBe(0);
    for (let i = 0; i < SHOPPING_LIMITS.lists; i++) await api.call('POST', '/shopping-lists', eve, { name: `${i}` });
    const small = nextDay();
    await plan(eve, small, { recipeId: await recipe(eve, recipeOf('Small', [item('egg', 1, null)])) });
    expect((await generate(eve, small)).status).toBe(400);
    expect(await count()).toBe(SHOPPING_LIMITS.lists);
  });
});
