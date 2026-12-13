import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { HOUSEHOLD_CODE_REFUSED } from '@/auth/auth';
import { createMailer } from '@/email';
import { INVITE_HEADER } from '@/instance/invites';
import { type FakeSmtp, type RecipeApi, recipeApi, recipeBody, startFakeSmtp } from '@/testing';
import { HOUSEHOLD_INVITE_HEADER } from './codes';
import { CODE_UNUSABLE, NO_MAILER } from './invites';

const origin = 'http://localhost:3000';
type Role = 'admin' | 'member' | 'viewer';

async function idOf(res: Response | Promise<Response>): Promise<string> {
  return ((await (await res).json()) as { id: string }).id;
}

/** The small helpers every block here uses. */
function helpers(api: () => RecipeApi): {
  household: (cookie: string, name?: string) => Promise<string>;
  invite: (cookie: string, hid: string, roleName?: Role) => Promise<string>;
  accept: (cookie: string, code: string) => Promise<Response>;
  join: (owner: string, who: string, hid: string, roleName?: Role) => Promise<void>;
  recipe: (cookie: string, name?: string) => Promise<string>;
  share: (cookie: string, hid: string, type: string, id: string, permissions?: object) => Promise<Response>;
  unshare: (cookie: string, hid: string, type: string, id: string) => Promise<Response>;
  userId: (cookie: string) => Promise<string>;
} {
  const household = (cookie: string, name = 'Home'): Promise<string> =>
    idOf(api().call('POST', '/households', cookie, { name }));
  const invite = async (cookie: string, hid: string, roleName: Role = 'member'): Promise<string> => {
    const res = await api().call('POST', `/households/${hid}/invites`, cookie, { roleName });
    expect(res.status).toBe(201);
    return ((await res.json()) as { code: string }).code;
  };
  const accept = (cookie: string, code: string): Promise<Response> =>
    api().call('POST', '/household-invites/accept', cookie, { code });
  return {
    household,
    invite,
    accept,
    join: async (owner: string, who: string, hid: string, roleName: Role = 'member'): Promise<void> => {
      expect((await accept(who, await invite(owner, hid, roleName))).status).toBe(200);
    },
    recipe: (cookie: string, name = 'Lentil soup'): Promise<string> =>
      idOf(api().call('POST', '/recipes', cookie, recipeBody({ name }))),
    share: (cookie: string, hid: string, type: string, id: string, permissions = {}): Promise<Response> =>
      api().call('PUT', `/households/${hid}/grants/${type}/${id}`, cookie, { permissions }),
    unshare: (cookie: string, hid: string, type: string, id: string): Promise<Response> =>
      api().call('DELETE', `/households/${hid}/grants/${type}/${id}`, cookie),
    userId: async (cookie: string): Promise<string> =>
      ((await (await api().call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id,
  };
}

describe.skipIf(!testDatabaseUrl)('households and membership', () => {
  let t: FreshDb;
  let api: RecipeApi;
  const h = helpers(() => api);
  let ann = '';
  let bob = '';
  let cat = '';
  let dan = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cat = await api.signUp('Cat');
    dan = await api.signUp('Dan');
  });
  afterAll(() => t.drop());

  const roleIn = async (cookie: string, hid: string): Promise<string | number> => {
    const res = await api.call('GET', `/households/${hid}`, cookie);
    return res.ok ? ((await res.json()) as { roleName: string }).roleName : res.status;
  };

  test('a household picture: managers set their own upload, members see it, nobody else', async () => {
    const hid = await h.household(ann, 'Pictured');
    await h.join(ann, bob, hid);
    const mine = await api.readyPhoto(ann);
    const bobs = await api.readyPhoto(bob);
    const set = (cookie: string, image: string | null): Promise<Response> =>
      api.call('PATCH', `/households/${hid}`, cookie, { image });
    const see = async (cookie: string): Promise<number> =>
      (await api.call('GET', `/media/${mine}/thumb`, cookie)).status;

    expect(await see(bob)).toBe(404);
    expect((await set(bob, bobs)).status).toBe(403);
    expect((await set(ann, bobs)).status).toBe(400);
    expect(((await (await set(ann, mine)).json()) as { image: string }).image).toBe(mine);
    expect(await see(bob)).toBe(200);
    expect(await see(dan)).toBe(404);
    expect((await set(ann, null)).status).toBe(200);
    expect(await see(bob)).toBe(404);
  });

  test('signed out is 401; a household you are not in is 404 whatever you try', async () => {
    const hid = await h.household(ann);
    expect((await api.call('GET', '/households')).status).toBe(401);
    for (const [method, path, body] of [
      ['GET', `/households/${hid}`],
      ['PATCH', `/households/${hid}`, { name: 'Mine now' }],
      ['DELETE', `/households/${hid}`],
      ['GET', `/households/${hid}/invites`],
      ['POST', `/households/${hid}/invites`, { roleName: 'viewer' }],
      ['GET', `/households/${hid}/shared`],
      ['DELETE', `/households/${hid}/members/${await h.userId(ann)}`],
    ] as const) {
      expect([path, (await api.call(method, path, dan, body)).status]).toEqual([path, 404]);
    }
  });

  test('a code works once, not after revoking or expiry, and not twice for one person', async () => {
    const hid = await h.household(ann);
    const code = await h.invite(ann, hid);
    expect((await h.accept(bob, code.toLowerCase().replaceAll('-', ' '))).status).toBe(200);
    expect(await roleIn(bob, hid)).toBe('member');
    const reused = await h.accept(cat, code);
    expect([reused.status, await reused.json()]).toEqual([400, { error: CODE_UNUSABLE }]);

    // Already a member: refused, and the code is still good for someone else.
    const second = await h.invite(ann, hid, 'viewer');
    expect((await h.accept(bob, second)).status).toBe(409);
    expect((await h.accept(cat, second)).status).toBe(200);

    const third = await h.invite(ann, hid);
    const list = (await (await api.call('GET', `/households/${hid}/invites`, ann)).json()) as { id: string }[];
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(third);
    expect((await api.call('DELETE', `/households/${hid}/invites/${list[0]?.id}`, ann)).status).toBe(204);
    expect((await h.accept(dan, third)).status).toBe(400);

    const fourth = await h.invite(ann, hid);
    await t.pool.query("update household_invites set expires_at = now() - interval '1 minute' where used_at is null");
    expect((await h.accept(dan, fourth)).status).toBe(400);
    const { rows } = await t.pool.query('select code_hash from household_invites');
    for (const r of rows) expect(r.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('roles: who may invite, promote and remove; the last owner stays until another takes over', async () => {
    const hid = await h.household(ann);
    await h.join(ann, bob, hid, 'admin');
    await h.join(ann, cat, hid, 'member');
    const [a, b, c] = [await h.userId(ann), await h.userId(bob), await h.userId(cat)];
    const setRole = async (cookie: string, target: string, roleName: string): Promise<number> =>
      (await api.call('PATCH', `/households/${hid}/members/${target}`, cookie, { roleName })).status;
    const remove = async (cookie: string, target: string): Promise<number> =>
      (await api.call('DELETE', `/households/${hid}/members/${target}`, cookie)).status;
    const inviteAs = async (cookie: string, roleName: string): Promise<number> =>
      (await api.call('POST', `/households/${hid}/invites`, cookie, { roleName })).status;

    expect([await inviteAs(cat, 'viewer'), await inviteAs(bob, 'admin'), await inviteAs(ann, 'owner')]).toEqual([
      403, 403, 403,
    ]);
    expect((await api.call('GET', `/households/${hid}/invites`, cat)).status).toBe(403);
    expect([await setRole(cat, c, 'owner'), await setRole(bob, b, 'owner'), await setRole(bob, a, 'viewer')]).toEqual([
      403, 403, 403,
    ]);
    expect([await remove(cat, b), await remove(bob, a), await remove(ann, a)]).toEqual([403, 403, 409]);
    expect(await setRole(ann, a, 'admin')).toBe(409);
    expect((await api.call('DELETE', `/households/${hid}`, bob)).status).toBe(403);
    expect(await setRole(bob, c, 'viewer')).toBe(204);

    // Demoted: the invites Bob could no longer make go with the role.
    const bobsCode = await h.invite(bob, hid, 'member');
    expect(await setRole(ann, b, 'member')).toBe(204);
    expect((await h.accept(dan, bobsCode)).status).toBe(400);

    expect(await setRole(ann, b, 'owner')).toBe(204);
    expect(await remove(ann, a)).toBe(204);
    expect(await roleIn(ann, hid)).toBe(404);
    // The last person out deletes the household.
    expect(await remove(bob, c)).toBe(204);
    expect(await remove(bob, b)).toBe(204);
    expect((await t.pool.query('select 1 from households where id = $1', [hid])).rows).toHaveLength(0);
  });

  test('a person can be in several households', async () => {
    const one = await h.household(dan, 'One');
    const two = await h.household(dan, 'Two');
    const mine = (await (await api.call('GET', '/households', dan)).json()) as { id: string }[];
    expect(mine.map((x) => x.id)).toEqual([one, two]);
  });

  test('without a mail server, asking to email an invite is refused and no invite is made', async () => {
    const hid = await h.household(ann);
    const res = await api.call('POST', `/households/${hid}/invites`, ann, {
      roleName: 'member',
      email: 'x@example.com',
    });
    expect([res.status, await res.json()]).toEqual([400, { error: NO_MAILER }]);
    expect((await (await api.call('GET', `/households/${hid}/invites`, ann)).json()) as unknown[]).toEqual([]);
  });

  test('guessing codes is rate limited', async () => {
    const eve = await api.signUp('Eve');
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await h.accept(eve, 'AAAA-AAAA-AAAA')).status);
    expect([statuses.filter((s) => s === 400).length, statuses.at(-1)]).toEqual([10, 429]);
  });
});

describe.skipIf(!testDatabaseUrl)('grants: what a household can reach, and nothing else', () => {
  let t: FreshDb;
  let api: RecipeApi;
  const h = helpers(() => api);
  let ann = '';
  let bob = '';
  let vic = '';
  let dan = '';
  let home = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann'); // owns what is shared
    bob = await api.signUp('Bob'); // member
    vic = await api.signUp('Vic'); // viewer
    dan = await api.signUp('Dan'); // not in the household
    home = await h.household(ann);
    await h.join(ann, bob, home, 'member');
    await h.join(ann, vic, home, 'viewer');
  });
  afterAll(() => t.drop());

  const get = async (cookie: string, id: string): Promise<number> =>
    (await api.call('GET', `/recipes/${id}`, cookie)).status;
  const idsIn = async (cookie: string, path: string): Promise<string[]> => {
    const body = (await (await api.call('GET', path, cookie)).json()) as { items: { id: string }[] };
    return body.items.map((x) => x.id);
  };
  const collection = (cookie: string, name: string): Promise<string> =>
    idOf(api.call('POST', '/collections', cookie, { name }));
  const put = async (cookie: string, cid: string, rid: string): Promise<number> =>
    (await api.call('PUT', `/collections/${cid}/recipes/${rid}`, cookie)).status;

  test('joining shares nothing', async () => {
    const id = await h.recipe(ann);
    expect([await get(bob, id), await get(vic, id)]).toEqual([404, 404]);
    expect(await idsIn(bob, '/recipes')).toEqual([]);
  });

  test('a shared recipe: read by members, never edited, gone on revoke from every read', async () => {
    const id = await h.recipe(ann);
    const photo = await api.readyPhoto(ann);
    await api.call('PUT', `/recipes/${id}`, ann, recipeBody({ image: photo, version: 1 }));
    const variant = (cookie: string): Promise<Response> => api.call('GET', `/media/${photo}/thumb`, cookie);
    expect((await variant(bob)).status).toBe(404);
    expect((await h.share(ann, home, 'recipe', id)).status).toBe(204);

    expect([await get(bob, id), await get(vic, id), await get(dan, id), await get('', id)]).toEqual([
      200, 200, 404, 404,
    ]);
    const shown = await variant(bob);
    expect(shown.status).toBe(200);
    expect(shown.headers.get('cache-control')).not.toContain('public');
    expect([(await variant(dan)).status, (await variant('')).status]).toEqual([404, 404]);
    // Upload state stays the uploader's.
    expect((await api.call('GET', `/media/${photo}`, bob)).status).toBe(404);
    // Sharing is not listing: their library stays their own.
    expect(await idsIn(bob, '/recipes')).not.toContain(id);
    expect(await idsIn(bob, '/explore')).not.toContain(id);

    // Read only: no edit, delete, visibility, history or re-share.
    for (const [method, path, body] of [
      ['PUT', `/recipes/${id}`, recipeBody({ version: 2 })],
      ['DELETE', `/recipes/${id}`],
      ['PUT', `/recipes/${id}/visibility`, { visibility: 'public' }],
      ['GET', `/recipes/${id}/versions`],
      ['GET', `/grants/recipe/${id}`],
      ['PUT', `/households/${home}/grants/recipe/${id}`, { permissions: {} }],
      ['DELETE', `/households/${home}/grants/recipe/${id}`],
    ] as const) {
      expect([path, (await api.call(method, path, bob, body)).status]).toEqual([path, 404]);
    }
    expect((await h.share(ann, home, 'recipe', id, { member: 'WritePermission' })).status).toBe(400);

    expect((await api.call('PUT', `/recipes/${id}/favourite`, bob)).status).toBe(204);
    expect((await api.call('PUT', `/recipes/${id}/cooking-note`, bob, { text: 'more chilli' })).status).toBe(200);
    expect(await idsIn(bob, '/recipes?favourite=true')).toContain(id);
    expect((await api.call('POST', `/recipes/${id}/adaptations`, dan)).status).toBe(404);

    expect((await h.unshare(ann, home, 'recipe', id)).status).toBe(204);
    expect(await get(bob, id)).toBe(404);
    expect((await variant(bob)).status).toBe(404);
    expect((await api.call('GET', `/recipes/${id}/cooking-note`, bob)).status).toBe(404);
    expect((await api.call('POST', `/recipes/${id}/adaptations`, bob)).status).toBe(404);
    expect(await idsIn(bob, '/recipes?favourite=true')).not.toContain(id);
  });

  test('an override narrows one role without touching the others', async () => {
    const id = await h.recipe(ann);
    await h.share(ann, home, 'recipe', id, { viewer: 'none' });
    expect([await get(bob, id), await get(vic, id)]).toEqual([200, 404]);
    const listed = async (cookie: string): Promise<boolean> =>
      JSON.stringify(await (await api.call('GET', `/households/${home}/shared`, cookie)).json()).includes(id);
    expect([await listed(bob), await listed(vic), await listed(ann)]).toEqual([true, false, true]);
  });

  test('a hidden recipe stays with its owner, grant or not', async () => {
    const id = await h.recipe(ann);
    await h.share(ann, home, 'recipe', id);
    await t.pool.query('update recipes set hidden_at = now() where id = $1', [id]);
    expect([await get(ann, id), await get(bob, id)]).toEqual([200, 404]);
    const shared = await (await api.call('GET', `/households/${home}/shared`, bob)).json();
    expect(JSON.stringify(shared)).not.toContain(id);
  });

  test('a shared collection: view only by default, write when widened, and it passes on only what its owner owns', async () => {
    const hers = await h.recipe(ann, 'Ann private');
    const later = await h.recipe(ann, 'Ann added later');
    const unshared = await h.recipe(ann, 'Ann unshared');
    const linked = await h.recipe(dan, 'Dan unlisted');
    await api.call('PUT', `/recipes/${linked}/visibility`, dan, { visibility: 'unlisted' });
    const bobs = await h.recipe(bob, 'Bob private');
    const cid = await collection(ann, 'Weeknights');
    expect([await put(ann, cid, hers), await put(ann, cid, linked)]).toEqual([204, 204]);
    const inIt = (cookie: string): Promise<string[]> => idsIn(cookie, `/collections/${cid}/recipes`);

    expect((await api.call('GET', `/collections/${cid}`, bob)).status).toBe(404);
    await h.share(ann, home, 'collection', cid);
    expect((await api.call('GET', `/collections/${cid}`, dan)).status).toBe(404);
    expect((await api.call('GET', `/collections/${cid}/recipes`, dan)).status).toBe(404);
    // Dan's unlisted link, saved by Ann, is not handed to her household.
    expect(await inIt(bob)).toEqual([hers]);
    expect((await (await api.call('GET', `/collections/${cid}`, bob)).json()) as object).toMatchObject({
      recipeCount: 1,
    });
    expect([await get(bob, hers), await get(bob, unshared)]).toEqual([200, 404]);
    // Recipes added later are shared too.
    await put(ann, cid, later);
    expect(await get(vic, later)).toBe(200);

    expect([await put(bob, cid, bobs), await put(vic, cid, bobs)]).toEqual([403, 403]);
    expect((await api.call('DELETE', `/collections/${cid}/recipes/${hers}`, bob)).status).toBe(403);
    expect((await api.call('PATCH', `/collections/${cid}`, bob, { name: 'x' })).status).toBe(404);

    await h.share(ann, home, 'collection', cid, { member: 'WritePermission' });
    expect([await put(bob, cid, bobs), await put(vic, cid, bobs), await put(dan, cid, linked)]).toEqual([
      204, 403, 404,
    ]);
    // Bob's own private recipe is in her collection, but still his alone.
    expect([await get(vic, bobs), await get(ann, bobs)]).toEqual([404, 404]);
    expect(await inIt(vic)).not.toContain(bobs);
    // A writer can't share the owner's recipe for them, even one they can read through another household.
    const away = await h.household(ann, 'Away');
    await h.join(ann, bob, away);
    await h.share(ann, away, 'recipe', unshared);
    expect(await put(bob, cid, unshared)).toBe(403);
    expect((await api.call('DELETE', `/collections/${cid}/recipes/${later}`, bob)).status).toBe(204);
    expect(await get(vic, later)).toBe(404);

    // Nor put back the owner's own, Public or not: it would stay shared after they made it Private.
    await api.call('PUT', `/recipes/${later}/visibility`, ann, { visibility: 'public' });
    expect(await put(bob, cid, later)).toBe(403);

    // A recipe Ann saved from someone else conveys nothing even when Dan is nowhere near the household.
    expect(await get(bob, linked)).toBe(200); // Unlisted: the link itself still opens, as before.
    await api.call('PUT', `/recipes/${linked}/visibility`, dan, { visibility: 'private' });
    expect(await get(bob, linked)).toBe(404);

    await h.unshare(ann, home, 'collection', cid);
    expect([(await api.call('GET', `/collections/${cid}`, bob)).status, await get(vic, hers)]).toEqual([404, 404]);
  });

  test('leaving ends both directions: what you could see, and what you shared', async () => {
    const eve = await api.signUp('Eve');
    await h.join(ann, eve, home);
    const hers = await h.recipe(ann);
    const eves = await h.recipe(eve);
    await h.share(ann, home, 'recipe', hers);
    await h.share(eve, home, 'recipe', eves);
    expect([await get(eve, hers), await get(bob, eves)]).toEqual([200, 200]);
    expect((await api.call('DELETE', `/households/${home}/members/${await h.userId(eve)}`, eve)).status).toBe(204);
    expect([await get(eve, hers), await get(bob, eves)]).toEqual([404, 404]);
    expect(await (await api.call('GET', `/grants/recipe/${eves}`, eve)).json()).toEqual([]);
    // Coming back does not bring the old shares with it.
    await h.join(ann, eve, home);
    expect(await get(bob, eves)).toBe(404);
  });

  test('becoming a viewer ends what you shared', async () => {
    const fay = await api.signUp('Fay');
    await h.join(ann, fay, home);
    const fays = await h.recipe(fay);
    await h.share(fay, home, 'recipe', fays);
    expect(await get(bob, fays)).toBe(200);
    const path = `/households/${home}/members/${await h.userId(fay)}`;
    expect((await api.call('PATCH', path, ann, { roleName: 'viewer' })).status).toBe(204);
    expect(await get(bob, fays)).toBe(404);
  });

  test('a viewer shares nothing into a household, and deleting it ends every grant', async () => {
    const vics = await h.recipe(vic);
    expect((await h.share(vic, home, 'recipe', vics)).status).toBe(403);
    expect((await h.share(dan, home, 'recipe', await h.recipe(dan))).status).toBe(404);
    const other = await h.household(ann, 'Short lived');
    await h.join(ann, dan, other);
    const id = await h.recipe(ann);
    await h.share(ann, other, 'recipe', id);
    expect(await get(dan, id)).toBe(200);
    expect((await api.call('DELETE', `/households/${other}`, ann)).status).toBe(204);
    expect(await get(dan, id)).toBe(404);
  });

  test('the export lists your households and what you shared, and nothing of other members', async () => {
    const res = await api.call('GET', '/me/export', bob);
    const text = new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await res.arrayBuffer())));
    expect(text).toContain('"households": [');
    expect(text).toContain('"roleName": "member"');
    expect(text).not.toContain('Ann');
    expect(text).not.toContain('Vic');
  });
});

describe.skipIf(!testDatabaseUrl)('invites by email and for people without an account', () => {
  let t: FreshDb;
  let smtp: FakeSmtp;
  let api: RecipeApi;
  const h = helpers(() => api);
  let ann = '';
  let bob = '';
  let home = '';

  beforeAll(async () => {
    t = await freshDb();
    smtp = await startFakeSmtp();
    const sendMail = createMailer({ url: `smtp://127.0.0.1:${smtp.port}`, from: 'Tanoor <t@example.com>' });
    api = recipeApi(t, { sendMail });
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    home = await h.household(ann, 'The <Smiths>');
  });
  afterAll(async () => {
    await smtp.stop();
    await t.drop();
  });

  test('an emailed invite carries the same code and a link to the join page, with names escaped', async () => {
    const from = smtp.mails.length;
    const res = await api.call('POST', `/households/${home}/invites`, ann, {
      roleName: 'member',
      email: 'kid@example.com',
    });
    const { code, url, emailed } = (await res.json()) as { code: string; url: string; emailed: boolean };
    expect([res.status, emailed, url]).toEqual([201, true, `${origin}/households/join?code=${code}`]);
    const mail = await smtp.waitFor((m) => m.includes('kid@example.com'), { from });
    expect(mail).toContain(code);
    expect(mail).toContain('&lt;Smiths&gt;');
  });

  test('a mail server that refuses the address leaves a usable code', async () => {
    smtp.refuse = true;
    const res = await api.call('POST', `/households/${home}/invites`, ann, {
      roleName: 'member',
      email: 'gone@example.com',
    });
    smtp.refuse = false;
    expect(res.status).toBe(201);
    expect((await h.accept(bob, ((await res.json()) as { code: string }).code)).status).toBe(200);
  });

  const signUpWith = (code: string, name: string): Response | Promise<Response> =>
    api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, [HOUSEHOLD_INVITE_HEADER]: code },
      body: JSON.stringify({
        email: `${name}-${crypto.randomUUID()}@example.com`,
        password: 'correct horse battery',
        name,
      }),
    });
  const members = async (): Promise<string[]> => {
    const body = (await (await api.call('GET', `/households/${home}`, ann)).json()) as { member: { name: string }[] };
    return body.member.map((m) => m.name);
  };

  test("invite-only: the admin's household code creates the account and joins it, once", async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
    const code = await h.invite(ann, home, 'viewer');
    expect((await signUpWith(code, 'Kid')).status).toBe(200);
    expect(await members()).toContain('Kid');
    const again = await signUpWith(code, 'Other');
    expect([again.status, ((await again.json()) as { message: string }).message]).toEqual([
      400,
      HOUSEHOLD_CODE_REFUSED,
    ]);
  });

  test("invite-only: anyone else's household code does not open sign-up, and stays unused", async () => {
    // Bob is not the instance admin, only an admin of this household.
    await api.call('PATCH', `/households/${home}/members/${await h.userId(bob)}`, ann, { roleName: 'admin' });
    const code = await h.invite(bob, home);
    expect((await signUpWith(code, 'Stranger')).status).toBe(400);
    expect(await members()).not.toContain('Stranger');
    const eve = await t.pool.query("select count(*)::int as n from users where name = 'Stranger'");
    expect(eve.rows[0].n).toBe(0);
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    expect((await signUpWith(code, 'Friend')).status).toBe(200);
    expect(await members()).toContain('Friend');
  });

  test('invite-only: a refused sign-up spends neither the account link nor the household code', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
    const code = await h.invite(ann, home);
    const res = await api.app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        [HOUSEHOLD_INVITE_HEADER]: code,
        [INVITE_HEADER]: 'no-such-link',
      },
      body: JSON.stringify({ email: 'late@example.com', password: 'correct horse battery', name: 'Late' }),
    });
    expect(res.status).toBe(400);
    expect((await signUpWith(code, 'Later')).status).toBe(200);
  });

  test('invite-only: a refused household code leaves the account link unused', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
    const made = await api.call('POST', '/admin/invites', ann);
    const token = new URL(((await made.json()) as { url: string }).url).searchParams.get('invite') ?? '';
    const signUp = (extra: Record<string, string>): Response | Promise<Response> =>
      api.app.request('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, [INVITE_HEADER]: token, ...extra },
        body: JSON.stringify({ email: 'kit@example.com', password: 'correct horse battery', name: 'Kit' }),
      });
    expect((await signUp({ [HOUSEHOLD_INVITE_HEADER]: 'AAAA-BBBB-CCCC' })).status).toBe(400);
    expect((await signUp({})).status).toBe(200);
  });

  test('single-user: a household code opens nothing', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'single_user' });
    const code = await h.invite(ann, home);
    expect((await signUpWith(code, 'Nobody')).status).toBe(400);
  });
});
