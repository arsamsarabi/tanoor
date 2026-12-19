// The expiry list behind the pantry badge, and the reminder setting.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi } from '@/testing';

describe.skipIf(!testDatabaseUrl)('expiring pantry items', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let dan = '';
  let pantry = '';

  const json = async <T>(res: Promise<Response>): Promise<T> => (await (await res).json()) as T;
  const expiring = (cookie: string, today = '2027-01-01'): Promise<{ days: number; items: { name: string }[] }> =>
    json(api.call('GET', `/pantry/expiring?today=${today}`, cookie));

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    dan = await api.signUp('Dan');
    pantry = (await json<{ id: string }>(api.call('PUT', '/pantry', ann))).id;
    for (const [name, expires] of [
      ['Old', '2026-12-30'],
      ['Soon', '2027-01-03'],
      ['Far', '2027-03-01'],
    ]) {
      await api.call('POST', `/shopping-lists/${pantry}/items`, ann, { name, expires });
    }
    await api.call('POST', `/shopping-lists/${pantry}/items`, ann, { name: 'Undated' });
    const home = (await json<{ id: string }>(api.call('POST', '/households', ann, { name: 'Home' }))).id;
    const { code } = await json<{ code: string }>(
      api.call('POST', `/households/${home}/invites`, ann, { roleName: 'member' }),
    );
    await api.call('POST', '/household-invites/accept', bob, { code });
    await api.call('PUT', `/households/${home}/grants/shoppingList/${pantry}`, ann, {});
  });
  afterAll(() => t.drop());

  test('past and soon items, by the default 3 days, earliest first', async () => {
    const r = await expiring(ann);
    expect(r.days).toBe(3);
    expect(r.items.map((i) => i.name)).toEqual(['Old', 'Soon']);
  });

  test('the lead time is the cook’s own setting, and null turns it off', async () => {
    expect(await json(api.call('GET', '/me/pantry-reminders', ann))).toEqual({ days: null });
    expect((await api.call('PUT', '/me/pantry-reminders', ann, { days: 0 })).status).toBe(200);
    expect((await expiring(ann)).items.map((i) => i.name)).toEqual(['Old']);
    expect((await api.call('PUT', '/me/pantry-reminders', ann, { days: 14 })).status).toBe(200);
    expect((await expiring(ann, '2027-02-20')).items.map((i) => i.name)).toEqual(['Old', 'Soon', 'Far']);
    for (const days of [15, -1, 1.5, '3'])
      expect((await api.call('PUT', '/me/pantry-reminders', ann, { days })).status).toBe(400);
    await api.call('PUT', '/me/pantry-reminders', ann, { days: null });
    expect(await json(api.call('GET', '/me/pantry-reminders', ann))).toEqual({ days: null });
    expect(await json(api.call('GET', '/me/pantry-reminders', bob))).toEqual({ days: null });
  });

  test('a household member sees a shared pantry’s items, an outsider nothing', async () => {
    expect((await expiring(bob)).items.map((i) => i.name)).toEqual(['Old', 'Soon']);
    expect((await expiring(dan)).items).toEqual([]);
  });

  test('a bad date is refused and a signed-out call is too', async () => {
    expect((await api.call('GET', '/pantry/expiring?today=soon', ann)).status).toBe(400);
    expect((await api.call('GET', '/pantry/expiring?today=2027-01-01')).status).toBe(401);
  });
});
