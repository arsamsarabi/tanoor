// Deleting your own account: password required, the admin refused, households handed on, photos gone from disk.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { storageKey } from '@tanoor/core/media';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { PIPELINE_VERSION } from '@tanoor/media';
import { type RecipeApi, recipeApi } from '@/testing';
import { ADMIN_CANNOT_DELETE } from './auth';

const password = 'correct horse battery';

describe.skipIf(!testDatabaseUrl)('deleting your own account', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let root = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    root = await api.signUp('Root');
  });
  afterAll(() => t.drop());

  const idOf = async (cookie: string): Promise<string> =>
    ((await (await api.call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id;
  const count = async (sql: string, id: string): Promise<number> => (await t.pool.query(sql, [id])).rowCount ?? 0;

  test('needs the right password', async () => {
    const cook = await api.signUp('Cook');
    const wrong = await api.call('POST', '/auth/delete-user', cook, { password: 'not the password' });
    expect(wrong.status).toBe(400);
    expect(await count('select 1 from users where id = $1', await idOf(cook))).toBe(1);
  });

  test('the admin cannot delete theirs', async () => {
    const res = await api.call('POST', '/auth/delete-user', root, { password });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toBe(ADMIN_CANNOT_DELETE);
    expect(await count('select 1 from users where id = $1', await idOf(root))).toBe(1);
  });

  test('removes the account, its data and its photo files, and hands its household on', async () => {
    const cook = await api.signUp('Leaver');
    const heir = await api.signUp('Heir');
    const id = await idOf(cook);
    const photo = await api.readyPhoto(cook);
    expect(await api.storage.get(storageKey(photo, 'original', PIPELINE_VERSION))).not.toBeNull();
    const created = (await (await api.call('POST', '/households', cook, { name: 'Home' })).json()) as { id: string };
    // Joining has its own flow and tests; the heir is put in directly.
    await t.pool.query("insert into household_members (household_id, user_id, role) values ($1, $2, 'member')", [
      created.id,
      await idOf(heir),
    ]);

    const res = await api.call('POST', '/auth/delete-user', cook, { password });
    expect(res.status).toBe(200);
    expect(await count('select 1 from users where id = $1', id)).toBe(0);
    expect(await count('select 1 from media_assets where owner_user_id = $1', id)).toBe(0);
    expect(await api.storage.get(storageKey(photo, 'original', PIPELINE_VERSION))).toBeNull();
    const owners = await t.pool.query("select 1 from household_members where household_id = $1 and role = 'owner'", [
      created.id,
    ]);
    expect(owners.rowCount).toBe(1);
  });
});
