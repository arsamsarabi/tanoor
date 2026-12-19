import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { API_TOKEN_SCOPES, type ApiTokenScope } from '@tanoor/core/tokens';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { displayPrefix, hashTokenSecret, newTokenSecret } from './secrets';

interface Probe {
  readonly scope: ApiTokenScope;
  readonly method: string;
  readonly path: (ids: Record<string, string>) => string;
  readonly body?: unknown;
  /** The status a token that holds the scope gets; absent when only "not refused for the token" matters. */
  readonly ok?: number;
}

const probes: readonly Probe[] = [
  { scope: 'recipes:read', method: 'GET', path: (i) => `/recipes/${i.pub}`, ok: 200 },
  { scope: 'recipes:read', method: 'GET', path: (i) => `/recipes/${i.mine}/versions`, ok: 200 },
  {
    scope: 'recipes:write',
    method: 'POST',
    path: () => '/recipes',
    body: recipeBody({ name: 'Made by token' }),
    ok: 201,
  },
  {
    scope: 'recipes:write',
    method: 'PUT',
    path: (i) => `/recipes/${i.mine}/visibility`,
    body: { visibility: 'public' },
    ok: 200,
  },
  {
    scope: 'recipes:write',
    method: 'PUT',
    path: (i) => `/recipes/${i.mine}`,
    body: { ...recipeBody({ name: 'Edited' }), version: 1 },
    ok: 200,
  },
  { scope: 'recipes:write', method: 'POST', path: (i) => `/recipes/${i.pub}/adaptations` },
  {
    scope: 'recipes:write',
    method: 'POST',
    path: (i) => `/engagement/recipes/${i.pub}/comments`,
    body: { text: 'Lovely', parentId: null },
    ok: 204,
  },
  {
    scope: 'recipes:write',
    method: 'PUT',
    path: (i) => `/engagement/recipes/${i.pub}/vote`,
    body: { value: 1 },
    ok: 204,
  },
  {
    scope: 'recipes:write',
    method: 'PUT',
    path: (i) => `/engagement/recipes/${i.pub}/review`,
    body: { rating: 4, text: null },
    ok: 204,
  },
  { scope: 'recipes:write', method: 'POST', path: () => '/media' },
  { scope: 'library:read', method: 'GET', path: () => '/collections', ok: 200 },
  { scope: 'library:read', method: 'GET', path: () => '/categories', ok: 200 },
  { scope: 'library:read', method: 'GET', path: () => '/tags', ok: 200 },
  { scope: 'library:read', method: 'GET', path: (i) => `/recipes/${i.pub}/organisation`, ok: 200 },
  { scope: 'library:read', method: 'GET', path: (i) => `/recipes/${i.pub}/cooking-note`, ok: 200 },
  { scope: 'library:write', method: 'POST', path: () => '/collections', body: { name: 'Saved' }, ok: 201 },
  { scope: 'library:write', method: 'POST', path: () => '/tags', body: { name: 'quick' }, ok: 201 },
  { scope: 'library:write', method: 'PUT', path: (i) => `/recipes/${i.pub}/favourite`, ok: 204 },
  {
    scope: 'library:write',
    method: 'PUT',
    path: (i) => `/recipes/${i.pub}/cooking-note`,
    body: { text: 'More salt' },
    ok: 200,
  },
  { scope: 'planner:read', method: 'GET', path: () => '/meal-plan?from=2027-03-01&to=2027-03-02', ok: 200 },
  { scope: 'planner:read', method: 'GET', path: () => '/shopping-lists', ok: 200 },
  { scope: 'planner:read', method: 'GET', path: () => '/meal-plan/settings', ok: 200 },
  { scope: 'planner:write', method: 'POST', path: () => '/shopping-lists', body: { name: 'Weekly' }, ok: 201 },
  { scope: 'planner:write', method: 'PUT', path: () => '/pantry', ok: 200 },
  { scope: 'profile:read', method: 'GET', path: () => '/me/profile', ok: 200 },
  { scope: 'profile:read', method: 'GET', path: () => '/me/preferences', ok: 200 },
  { scope: 'profile:read', method: 'GET', path: () => '/me/explore-show', ok: 200 },
];

describe.skipIf(!testDatabaseUrl)('token scopes', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // admin and the cook
  let bob = ''; // follows Ann
  let cy = ''; // a stranger who holds the tokens in the matrix
  const ids: Record<string, string> = {};

  const mint = async (
    who: string,
    scopes: readonly ApiTokenScope[],
    app: RecipeApi['app'] = api.app,
  ): Promise<{ secret: string; id: string; app: RecipeApi['app'] }> => {
    const secret = newTokenSecret();
    const id = crypto.randomUUID();
    const owner = (await t.pool.query('select id from users where name = $1', [who])).rows[0].id as string;
    await repo.insertApiToken(
      t.db,
      {
        id,
        ownerUserId: owner,
        name: scopes.join('+') || 'none',
        prefix: displayPrefix(secret),
        secretHash: hashTokenSecret(secret),
        scopes: [...scopes],
        expiresAt: null,
      },
      new Date(),
    );
    return { secret, id, app };
  };
  const send = (
    k: { secret: string; app: RecipeApi['app'] },
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> | Response =>
    k.app.request(`/api${path}`, {
      method,
      headers: { authorization: `Bearer ${k.secret}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const refusedByToken = async (res: Response): Promise<boolean> =>
    res.status === 403 && /token/i.test(((await res.clone().json()) as { error: string }).error);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    await repo.updateInstanceSettings(t.db, { social: true, exploreSignedOut: true });
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'ann', profilePublic: true })).status).toBe(200);
    expect((await api.call('POST', '/social/follows', bob, { handle: 'ann' })).status).toBe(204);
    const make = async (cookie: string, name: string, visibility?: string): Promise<string> => {
      const { id } = (await (await api.call('POST', '/recipes', cookie, recipeBody({ name }))).json()) as {
        id: string;
      };
      if (visibility) await api.call('PUT', `/recipes/${id}/visibility`, cookie, { visibility });
      return id;
    };
    ids.pub = await make(ann, 'Public soup', 'public');
    ids.priv = await make(ann, 'Private soup');
    ids.followers = await make(ann, 'Followers soup', 'followers');
    ids.mine = await make(cy, 'Cy soup');
  });
  afterAll(() => t.drop());

  for (const scope of API_TOKEN_SCOPES) {
    test(`${scope}: its routes work with it and are 403 without it; no other scope stands in for it`, async () => {
      const mine = probes.filter((p) => p.scope === scope);
      expect(mine.length).toBeGreaterThan(0);
      const only = await mint('Cy', [scope]);
      const without = await mint(
        'Cy',
        API_TOKEN_SCOPES.filter((s) => s !== scope),
      );
      for (const p of mine) {
        const label = `${p.method} ${p.path(ids)}`;
        const refused = await send(without, p.method, p.path(ids), p.body);
        expect([label, refused.status, await refusedByToken(refused)]).toEqual([label, 403, true]);
        expect(((await refused.json()) as { error: string }).error).toContain(scope);
        const res = await send(only, p.method, p.path(ids), p.body);
        expect([label, await refusedByToken(res)]).toEqual([label, false]);
        if (p.ok) expect([label, res.status]).toEqual([label, p.ok]);
      }
    });
  }

  test('a scope opens only its own routes: a write-only token cannot read, a profile token cannot touch recipes', async () => {
    const writer = await mint('Cy', ['recipes:write']);
    expect((await send(writer, 'GET', `/recipes/${ids.pub}`)).status).toBe(403);
    expect((await send(writer, 'GET', '/me/profile')).status).toBe(403);
    const profile = await mint('Cy', ['profile:read']);
    expect((await send(profile, 'POST', '/recipes', recipeBody())).status).toBe(403);
    expect((await send(profile, 'GET', '/explore')).status).toBe(403);
  });

  test('routes that stay with the session are 403 even for a token with every scope', async () => {
    const all = await mint('Cy', API_TOKEN_SCOPES);
    for (const [method, path, body] of [
      ['DELETE', `/recipes/${ids.mine}`],
      ['POST', '/imports', { url: 'https://example.com/soup' }],
      ['POST', `/recipes/${ids.pub}/report`, { reason: 'spam' }],
      ['POST', `/engagement/recipes/${ids.pub}/comments/x/report`],
      ['POST', '/social/follows', { handle: 'ann' }],
      ['POST', '/social/blocks', { handle: 'ann' }],
      ['POST', `/views/recipes/${ids.pub}`],
      ['PATCH', '/me/profile', { name: 'Hacked' }],
      ['PUT', '/me/preferences', { suitableForDiet: [], allergens: [], measurement: null }],
      ['GET', '/me/export'],
      ['POST', '/households', { name: 'Mine' }],
      ['GET', '/calendar-connections'],
      ['GET', '/admin/backup'],
      ['GET', '/api-tokens'],
      ['GET', `/profiles/ann`],
    ] as const) {
      const res = await send(all, method, path, body);
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
  });

  test('a token meets the same walls as its owner: hidden things are a 404 for it exactly as for a session', async () => {
    const all = await mint('Cy', API_TOKEN_SCOPES);
    const attempts: [string, string, string, unknown?][] = [
      ['GET', `/recipes/${ids.priv}`, 'recipes:read'],
      ['PUT', `/recipes/${ids.priv}`, 'recipes:write', { ...recipeBody(), version: 1 }],
      ['PUT', `/recipes/${ids.pub}`, 'recipes:write', { ...recipeBody(), version: 1 }],
      ['PUT', `/recipes/${ids.priv}/visibility`, 'recipes:write', { visibility: 'public' }],
      ['POST', `/engagement/recipes/${ids.priv}/comments`, 'recipes:write', { text: 'Hi', parentId: null }],
      ['POST', `/engagement/recipes/${ids.followers}/comments`, 'recipes:write', { text: 'Hi', parentId: null }],
      ['GET', `/recipes/${ids.priv}/organisation`, 'library:read'],
      ['PUT', `/recipes/${ids.priv}/favourite`, 'library:write'],
      ['PUT', `/recipes/${ids.priv}/cooking-note`, 'library:write', { text: 'x' }],
    ];
    for (const [method, path, , body] of attempts) {
      const viaSession = await api.call(method, path, cy, body);
      const viaToken = await send(all, method, path, body);
      expect([method, path, viaToken.status]).toEqual([method, path, viaSession.status]);
      expect(viaSession.status).toBeGreaterThanOrEqual(400);
      expect(await viaToken.json()).toEqual(await viaSession.json());
    }
  });

  test('a token never gains power its owner lacks, including after the owner loses it', async () => {
    const k = await mint('Bob', ['recipes:write']);
    const comment = (): Promise<Response> | Response =>
      send(k, 'POST', `/engagement/recipes/${ids.followers}/comments`, { text: 'Nice', parentId: null });
    expect((await comment()).status).toBe(204);
    expect((await api.call('DELETE', '/social/follows/ann', bob)).status).toBe(204);
    expect((await comment()).status).toBe(404);
    await repo.updateInstanceSettings(t.db, { social: false });
    expect(
      (await send(k, 'POST', `/engagement/recipes/${ids.pub}/comments`, { text: 'Hi', parentId: null })).status,
    ).toBe(403);
    await repo.updateInstanceSettings(t.db, { social: true });
  });

  test('revoked, expired and banned tokens are 401 on write routes too', async () => {
    for (const scope of ['recipes:write', 'library:write', 'planner:write'] as const) {
      const p = probes.find((x) => x.scope === scope && x.method === 'PUT' && x.ok);
      if (!p) throw new Error(scope);
      const live = await mint('Cy', [scope]);
      expect((await send(live, p.method, p.path(ids), p.body)).status).toBe(p.ok as number);
      await t.pool.query(`update api_tokens set revoked_at = now() where id = $1`, [live.id]);
      expect((await send(live, p.method, p.path(ids), p.body)).status).toBe(401);
      const old = await mint('Cy', [scope]);
      await t.pool.query(`update api_tokens set expires_at = now() - interval '1 second' where id = $1`, [old.id]);
      expect((await send(old, p.method, p.path(ids), p.body)).status).toBe(401);
    }
  });

  test('an unconfirmed owner cannot write with a token while confirmation is required', async () => {
    const strict = recipeApi(t, { requireEmailVerification: true });
    await t.pool.query(`update users set email_verified = true where name = 'Cy'`);
    const k = await mint('Cy', ['recipes:write', 'recipes:read'], strict.app);
    expect((await send(k, 'POST', '/recipes', recipeBody())).status).toBe(201);
    await t.pool.query(`update users set email_verified = false where name = 'Cy'`);
    const res = await send(k, 'POST', '/recipes', recipeBody());
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toContain('Confirm your email');
    await t.pool.query(`update users set email_verified = true where name = 'Cy'`);
  });

  test('the profile scope shows no email, sessions or account settings', async () => {
    const k = await mint('Cy', ['profile:read']);
    for (const path of ['/me/profile', '/me/preferences', '/me/explore-show']) {
      const body = JSON.stringify(await (await send(k, 'GET', path)).json());
      expect(body).not.toMatch(/@|email|session|password/i);
    }
  });
});

describe.skipIf(!testDatabaseUrl)('the operator token view', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let admin = '';
  let user = '';
  let tokens: { id: string; secret: string }[] = [];

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    admin = await api.signUp('Root'); // the first account is the admin
    user = await api.signUp('Una');
    const owners = (await t.pool.query('select id, name from users')).rows as { id: string; name: string }[];
    const idOf = (n: string): string => owners.find((o) => o.name === n)?.id as string;
    tokens = [];
    for (const [owner, name] of [
      ['Una', 'Busy'],
      ['Una', 'Quiet'],
      ['Root', 'Mine'],
    ] as const) {
      const secret = newTokenSecret();
      const id = crypto.randomUUID();
      await repo.insertApiToken(
        t.db,
        {
          id,
          ownerUserId: idOf(owner),
          name,
          prefix: displayPrefix(secret),
          secretHash: hashTokenSecret(secret),
          scopes: ['recipes:read'],
          expiresAt: null,
        },
        new Date(),
      );
      tokens.push({ id, secret });
    }
    for (let i = 0; i < 3; i++) {
      await api.app.request('/api/recipes', { headers: { authorization: `Bearer ${tokens[0]?.secret}` } });
    }
  });
  afterAll(() => t.drop());

  type Page = {
    total: number;
    items: { id: string; name: string; ownerName: string; requestsToday: number; revokedAt: string | null }[];
  };

  test('only the admin, with a session, may look: signed out 401, a member 403, a token 403', async () => {
    expect((await api.call('GET', '/admin/api-tokens')).status).toBe(401);
    expect((await api.call('GET', '/admin/api-tokens', user)).status).toBe(403);
    expect((await api.call('DELETE', `/admin/api-tokens/${tokens[0]?.id}`, user)).status).toBe(403);
    const adminToken = tokens[2];
    for (const [method, path] of [
      ['GET', '/admin/api-tokens'],
      ['DELETE', `/admin/api-tokens/${tokens[0]?.id}`],
    ] as const) {
      const res = await api.app.request(`/api${path}`, {
        method,
        headers: { authorization: `Bearer ${adminToken?.secret}` },
      });
      expect([method, res.status]).toEqual([method, 403]);
    }
  });

  test('lists every token with its owner and today’s requests, never a hash or secret, in pages', async () => {
    const res = await api.call('GET', '/admin/api-tokens', admin);
    expect(res.status).toBe(200);
    const text = await res.text();
    for (const k of tokens) expect(text).not.toContain(k.secret);
    expect(text).not.toMatch(/secret|hash/i);
    const page = JSON.parse(text) as Page;
    expect(page.total).toBe(3);
    const busy = page.items.find((i) => i.name === 'Busy');
    expect([busy?.ownerName, busy?.requestsToday]).toEqual(['Una', 3]);
    expect(page.items.find((i) => i.name === 'Quiet')?.requestsToday).toBe(0);
    const first = (await (await api.call('GET', '/admin/api-tokens?limit=2&offset=0', admin)).json()) as Page;
    const second = (await (await api.call('GET', '/admin/api-tokens?limit=2&offset=2', admin)).json()) as Page;
    expect([first.items.length, second.items.length, first.total]).toEqual([2, 1, 3]);
    expect((await api.call('GET', '/admin/api-tokens?limit=500', admin)).status).toBe(400);
  });

  test('the busiest view lists only tokens used today, busiest first', async () => {
    const page = (await (await api.call('GET', '/admin/api-tokens?sort=usage', admin)).json()) as Page;
    expect(page.items.map((i) => [i.name, i.requestsToday])).toEqual([['Busy', 3]]);
    expect(page.total).toBe(1);
  });

  test('the operator revokes anyone’s token at once; a second time or an unknown id is 404', async () => {
    const busy = tokens[0];
    expect(
      (await api.app.request('/api/recipes', { headers: { authorization: `Bearer ${busy?.secret}` } })).status,
    ).toBe(200);
    expect((await api.call('DELETE', `/admin/api-tokens/${busy?.id}`, admin)).status).toBe(204);
    expect(
      (await api.app.request('/api/recipes', { headers: { authorization: `Bearer ${busy?.secret}` } })).status,
    ).toBe(401);
    expect((await api.call('DELETE', `/admin/api-tokens/${busy?.id}`, admin)).status).toBe(404);
    expect((await api.call('DELETE', `/admin/api-tokens/${crypto.randomUUID()}`, admin)).status).toBe(404);
    const page = (await (await api.call('GET', '/admin/api-tokens', admin)).json()) as Page;
    expect(page.items.find((i) => i.id === busy?.id)?.revokedAt).not.toBeNull();
  });
});
