// Who is refused: every way a household grant ends or never applied, against every place it would let a member
// read, plus what account deletion, a full household and shared collections do.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { HOUSEHOLD_LIMITS } from '@tanoor/core/households';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { HOUSEHOLD_INVITE_HEADER } from './codes';
import { SHARED_PAGE } from './grants';
import { FULL } from './members';

const origin = 'http://localhost:3000';

interface Shared {
  hid: string;
  owner: string;
  member: string;
  recipe: string;
  photo: string;
}

describe.skipIf(!testDatabaseUrl)('household denial', () => {
  let t: FreshDb;
  let api: RecipeApi;
  /** The instance admin. */
  let root = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    root = await api.signUp('Root');
  });
  afterAll(() => t.drop());

  const json = async <T>(res: Response | Promise<Response>): Promise<T> => (await (await res).json()) as T;
  const ok = async (res: Response | Promise<Response>): Promise<void> => {
    expect((await res).status).toBeLessThan(300);
  };
  const userId = async (cookie: string): Promise<string> =>
    (await json<{ user: { id: string } }>(api.call('GET', '/auth/get-session', cookie))).user.id;
  const household = async (cookie: string): Promise<string> =>
    (await json<{ id: string }>(api.call('POST', '/households', cookie, { name: 'Home' }))).id;
  const code = async (cookie: string, hid: string, roleName = 'member'): Promise<string> =>
    (await json<{ code: string }>(api.call('POST', `/households/${hid}/invites`, cookie, { roleName }))).code;
  const join = async (owner: string, who: string, hid: string, roleName = 'member'): Promise<void> =>
    ok(api.call('POST', '/household-invites/accept', who, { code: await code(owner, hid, roleName) }));
  const grant = (cookie: string, hid: string, type: string, id: string, permissions = {}): Promise<void> =>
    ok(api.call('PUT', `/households/${hid}/grants/${type}/${id}`, cookie, { permissions }));
  const recipe = async (cookie: string, over: Record<string, unknown> = {}): Promise<string> =>
    (await json<{ id: string }>(api.call('POST', '/recipes', cookie, recipeBody(over)))).id;
  const collection = async (cookie: string, name: string): Promise<string> =>
    (await json<{ id: string }>(api.call('POST', '/collections', cookie, { name }))).id;
  const put = async (cookie: string, cid: string, rid: string): Promise<number> =>
    (await api.call('PUT', `/collections/${cid}/recipes/${rid}`, cookie)).status;
  const members = async (cookie: string, hid: string): Promise<{ name: string; roleName: string }[]> =>
    (await json<{ member: { name: string; roleName: string }[] }>(api.call('GET', `/households/${hid}`, cookie)))
      .member;
  const removeUser = async (cookie: string): Promise<void> =>
    ok(api.call('POST', '/auth/admin/remove-user', root, { userId: await userId(cookie) }));

  /** An owner and a member; the owner's Private recipe, with a photo, shared and favourited by the member. */
  async function shared(): Promise<Shared> {
    const owner = await api.signUp('Olive');
    const member = await api.signUp('Mo');
    const hid = await household(owner);
    await join(owner, member, hid);
    const photo = await api.readyPhoto(owner);
    const id = await recipe(owner, { image: photo });
    await grant(owner, hid, 'recipe', id);
    await ok(api.call('PUT', `/recipes/${id}/favourite`, member));
    return { hid, owner, member, recipe: id, photo };
  }

  /** Every read the grant opened, as the statuses the member gets and whether lists still carry it. */
  async function reads(s: Shared): Promise<Record<string, boolean>> {
    const status = async (method: string, path: string): Promise<boolean> =>
      (await api.call(method, path, s.member)).status < 300;
    const listed = async (path: string): Promise<boolean> => {
      const res = await api.call('GET', path, s.member);
      return res.ok && (await res.text()).includes(s.recipe);
    };
    return {
      recipe: await status('GET', `/recipes/${s.recipe}`),
      photo: await status('GET', `/media/${s.photo}/thumb`),
      cookingNote: await status('GET', `/recipes/${s.recipe}/cooking-note`),
      organisation: await status('GET', `/recipes/${s.recipe}/organisation`),
      favourites: await listed('/recipes?favourite=true'),
      householdList: await listed(`/households/${s.hid}/shared`),
      adapt: await status('POST', `/recipes/${s.recipe}/adaptations`),
    };
  }
  const every = (value: boolean): Record<string, boolean> => ({
    recipe: value,
    photo: value,
    cookingNote: value,
    organisation: value,
    favourites: value,
    householdList: value,
    adapt: value,
  });

  const endings: [string, (s: Shared) => Promise<void>][] = [
    ['the grant is revoked', (s) => ok(api.call('DELETE', `/households/${s.hid}/grants/recipe/${s.recipe}`, s.owner))],
    ["the grant says none for the member's role", (s) => grant(s.owner, s.hid, 'recipe', s.recipe, { member: 'none' })],
    [
      'an admin hides the recipe',
      async (s) => {
        await t.pool.query('update recipes set hidden_at = now() where id = $1', [s.recipe]);
      },
    ],
    [
      'the member leaves',
      async (s) => ok(api.call('DELETE', `/households/${s.hid}/members/${await userId(s.member)}`, s.member)),
    ],
    [
      'the member is removed',
      async (s) => ok(api.call('DELETE', `/households/${s.hid}/members/${await userId(s.member)}`, s.owner)),
    ],
    [
      'the recipe owner leaves',
      async (s) => {
        const path = `/households/${s.hid}/members`;
        await ok(api.call('PATCH', `${path}/${await userId(s.member)}`, s.owner, { roleName: 'owner' }));
        await ok(api.call('DELETE', `${path}/${await userId(s.owner)}`, s.owner));
      },
    ],
    [
      'the recipe owner becomes a viewer',
      async (s) => {
        const path = `/households/${s.hid}/members`;
        await ok(api.call('PATCH', `${path}/${await userId(s.member)}`, s.owner, { roleName: 'owner' }));
        await ok(api.call('PATCH', `${path}/${await userId(s.owner)}`, s.member, { roleName: 'viewer' }));
      },
    ],
    ['the household is deleted', (s) => ok(api.call('DELETE', `/households/${s.hid}`, s.owner))],
    ["the recipe owner's account is deleted", (s) => removeUser(s.owner)],
  ];

  test.each(endings)('once %s, every read is refused', async (_name, end) => {
    const s = await shared();
    expect(await reads(s)).toEqual(every(true));
    await end(s);
    expect(await reads(s)).toEqual(every(false));
  });

  test("a recipe's own none beats a shared collection that holds it, in that household only", async () => {
    const s = await shared();
    const cid = await collection(s.owner, 'Weeknights');
    expect(await put(s.owner, cid, s.recipe)).toBe(204);
    await grant(s.owner, s.hid, 'collection', cid);
    await grant(s.owner, s.hid, 'recipe', s.recipe, { member: 'none' });
    expect(await reads(s)).toEqual(every(false));
    const inIt = await json<{ items: unknown[] }>(api.call('GET', `/collections/${cid}/recipes`, s.member));
    expect(inIt.items).toEqual([]);

    // A second household they are both in still shares it.
    const other = await household(s.owner);
    await join(s.owner, s.member, other);
    await grant(s.owner, other, 'collection', cid);
    expect((await api.call('GET', `/recipes/${s.recipe}`, s.member)).status).toBe(200);
  });

  test('a shared collection is offered for adding only to those who may write, never for its own recipes', async () => {
    const s = await shared();
    const viewer = await api.signUp('Vee');
    await join(s.owner, viewer, s.hid, 'viewer');
    const cid = await collection(s.owner, 'Family');
    const theirs = await recipe(s.member);
    interface Org {
      sharedCollections: { id: string; name: string; holds: boolean; ownerName: string }[];
    }
    const offered = async (cookie: string, rid: string): Promise<Org['sharedCollections']> =>
      (await json<Org>(api.call('GET', `/recipes/${rid}/organisation`, cookie))).sharedCollections;
    const can = async (cookie: string): Promise<{ isOwner: boolean; permissionType: string }> =>
      json(api.call('GET', `/collections/${cid}`, cookie));

    expect((await api.call('GET', `/collections/${cid}`, s.member)).status).toBe(404);
    await grant(s.owner, s.hid, 'collection', cid);
    expect(await offered(s.member, theirs)).toEqual([]);
    expect(await can(s.member)).toMatchObject({ isOwner: false, permissionType: 'ReadPermission' });
    expect(await put(s.member, cid, theirs)).toBe(403);

    await grant(s.owner, s.hid, 'collection', cid, { member: 'WritePermission' });
    expect(await offered(s.member, theirs)).toEqual([{ id: cid, name: 'Family', ownerName: 'Olive', holds: false }]);
    expect(await put(s.member, cid, theirs)).toBe(204);
    expect((await offered(s.member, theirs))[0]?.holds).toBe(true);
    expect(await can(s.member)).toMatchObject({ permissionType: 'WritePermission' });
    expect(await can(s.owner)).toMatchObject({ isOwner: true, permissionType: 'WritePermission' });
    // The owner's recipe, a viewer, and a stranger.
    expect(await offered(s.member, s.recipe)).toEqual([]);
    expect(await put(s.member, cid, s.recipe)).toBe(403);
    expect(await offered(viewer, s.recipe)).toEqual([]);
    expect(await put(root, cid, s.recipe)).toBe(404);
    for (const [method, path, body] of [
      ['PATCH', `/collections/${cid}`, { name: 'Mine' }],
      ['DELETE', `/collections/${cid}`],
      ['GET', `/grants/collection/${cid}`],
      ['PUT', `/households/${s.hid}/grants/collection/${cid}`, { permissions: {} }],
      ['DELETE', `/households/${s.hid}/grants/collection/${cid}`],
    ] as const) {
      expect([path, method, (await api.call(method, path, s.member, body)).status]).toEqual([path, method, 404]);
    }
  });

  test('deleting an account hands its households on, and drops the ones nobody else is in', async () => {
    const boss = await api.signUp('Boss');
    const early = await api.signUp('Early');
    const deputy = await api.signUp('Deputy');
    const hid = await household(boss);
    const alone = await household(boss);
    await join(boss, early, hid);
    await join(boss, deputy, hid, 'admin');
    await removeUser(boss);
    // The admin over the longer-standing member.
    expect((await members(deputy, hid)).map((m) => [m.name, m.roleName])).toEqual([
      ['Early', 'member'],
      ['Deputy', 'owner'],
    ]);
    expect((await t.pool.query('select 1 from households where id = $1', [alone])).rowCount).toBe(0);
  });

  test('a full household takes nobody new, at sign-up either, and the code stays unused', async () => {
    const hid = await household(root);
    const invite = await code(root, hid);
    for (let i = 1; i < HOUSEHOLD_LIMITS.members; i++) {
      await t.pool.query("insert into users (id, name, email) values ($1, 'Filler', $1 || '@example.com')", [`f${i}`]);
      await t.pool.query("insert into household_members (household_id, user_id, role) values ($1, $2, 'member')", [
        hid,
        `f${i}`,
      ]);
    }
    const signUp = (): Response | Promise<Response> =>
      api.app.request('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, [HOUSEHOLD_INVITE_HEADER]: invite },
        body: JSON.stringify({ email: 'fifty-first@example.com', password: 'correct horse battery', name: 'Late' }),
      });
    const refused = await signUp();
    expect([refused.status, ((await refused.json()) as { message: string }).message]).toEqual([400, FULL]);
    await t.pool.query("delete from household_members where user_id = 'f1'");
    expect((await signUp()).status).toBe(200);
    expect((await members(root, hid)).length).toBe(HOUSEHOLD_LIMITS.members);
  });

  test("a list set to none for a role is absent from that role's shared list, and only that role's", async () => {
    const s = await shared();
    const viewer = await api.signUp('Vi');
    await join(s.owner, viewer, s.hid, 'viewer');
    const list = (await json<{ id: string }>(api.call('POST', '/shopping-lists', s.owner, { name: 'Secret list' }))).id;
    await grant(s.owner, s.hid, 'shoppingList', list, { member: 'none' });
    const listed = async (cookie: string): Promise<boolean> =>
      (await (await api.call('GET', `/households/${s.hid}/shared`, cookie)).text()).includes(list);
    expect([await listed(s.member), await listed(viewer), await listed(s.owner)]).toEqual([false, true, true]);
    expect((await api.call('GET', `/shopping-lists/${list}`, s.member)).status).toBe(404);
  });

  test('the shared list comes in pages, filtered before they are cut', async () => {
    const owner = await api.signUp('Pia');
    const member = await api.signUp('Pim');
    const hid = await household(owner);
    await join(owner, member, hid);
    const ownerId = await userId(owner);
    for (let i = 0; i <= SHARED_PAGE + 1; i++) {
      const { id } = await repo.insertNamed(t.db, 'collections', ownerId, `List ${i}`);
      // The newest is one the member may not see: it must not take a place on their first page.
      await repo.upsertGrant(t.db, hid, 'collection', id, i > SHARED_PAGE ? { member: 'none' } : {});
    }
    interface Page {
      items: { resourceId: string }[];
      nextOffset: number | null;
    }
    const page = (cookie: string, offset = 0): Promise<Page> =>
      json(api.call('GET', `/households/${hid}/shared?offset=${offset}`, cookie));
    const first = await page(member);
    const rest = await page(member, first.nextOffset ?? 0);
    expect([first.items.length, first.nextOffset, rest.items.length, rest.nextOffset]).toEqual([
      SHARED_PAGE,
      SHARED_PAGE,
      1,
      null,
    ]);
    expect(new Set([...first.items, ...rest.items].map((i) => i.resourceId)).size).toBe(SHARED_PAGE + 1);
    expect((await page(owner, SHARED_PAGE)).items.length).toBe(2);
    expect((await api.call('GET', `/households/${hid}/shared?offset=-1`, member)).status).toBe(400);
  });
});
