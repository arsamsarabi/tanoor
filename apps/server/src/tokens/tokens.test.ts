import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

interface Created {
  token: { id: string; prefix: string; scopes: string[]; expiresAt: string; name: string };
  secret: string;
}

describe.skipIf(!testDatabaseUrl)('API tokens', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // the cook (admin: the first account)
  let bob = ''; // follows Ann
  let cy = ''; // a stranger
  let gus = ''; // makes the tokens the limit tests use, apart from Ann's ten an hour
  const ids: Record<string, string> = {};

  const make = async (name: string, cookie = ann, body: Record<string, unknown> = {}): Promise<Created> => {
    const res = await api.call('POST', '/api-tokens', cookie, { name, scopes: ['recipes:read'], ...body });
    expect(res.status).toBe(201);
    return (await res.json()) as Created;
  };
  const withToken = (
    secret: string,
    path: string,
    method = 'GET',
    app: RecipeApi['app'] = api.app,
    extra: Record<string, string> = {},
  ): Response | Promise<Response> =>
    app.request(`/api${path}`, { method, headers: { authorization: `Bearer ${secret}`, ...extra } });
  const userId = async (name: string): Promise<string> =>
    (await t.pool.query('select id from users where name = $1', [name])).rows[0].id;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    gus = await api.signUp('Gus');
    await repo.updateInstanceSettings(t.db, { social: true, exploreSignedOut: true });
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'ann', profilePublic: true })).status).toBe(200);
    expect((await api.call('POST', '/social/follows', bob, { handle: 'ann' })).status).toBe(204);
    for (const visibility of ['private', 'followers', 'public']) {
      const res = await api.call('POST', '/recipes', ann, recipeBody({ name: `Recipe ${visibility}` }));
      ids[visibility] = ((await res.json()) as { id: string }).id;
      if (visibility !== 'private') {
        await api.call('PUT', `/recipes/${ids[visibility]}/visibility`, ann, { visibility });
      }
    }
  });
  afterAll(() => t.drop());

  test('the secret is shown once and only its SHA-256 is stored', async () => {
    const { token, secret } = await make('Script');
    expect(secret).toMatch(/^tnr_[A-Za-z0-9_-]{43}$/);
    expect(token.prefix).toBe(secret.slice(0, 8));
    const { rows } = await t.pool.query('select * from api_tokens where id = $1', [token.id]);
    expect(rows[0].secret_hash).toBe(createHash('sha256').update(secret).digest('hex'));
    expect(JSON.stringify(rows[0])).not.toContain(secret);
    const listed = await (await api.call('GET', '/api-tokens', ann)).json();
    expect(JSON.stringify(listed)).not.toContain(secret);
    expect(JSON.stringify(listed)).not.toContain(rows[0].secret_hash);
  });

  test('a token lists with its prefix, scopes and dates, defaults to a year, and revokes at once', async () => {
    const { token, secret } = await make('Laptop');
    const days = (new Date(token.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(364);
    expect(days).toBeLessThanOrEqual(365);
    const list = (await (await api.call('GET', '/api-tokens', ann)).json()) as {
      enabled: boolean;
      grantableScopes: string[];
      maxLive: number;
      tokens: { id: string; revokedAt: string | null; lastUsedAt: string | null }[];
    };
    expect(list.enabled).toBe(true);
    expect(list.grantableScopes).toEqual([
      'recipes:read',
      'recipes:write',
      'library:read',
      'library:write',
      'planner:read',
      'planner:write',
      'profile:read',
    ]);
    expect(list.maxLive).toBe(20);
    expect(list.tokens.find((k) => k.id === token.id)?.lastUsedAt).toBeNull();
    expect((await withToken(secret, '/recipes')).status).toBe(200);
    expect(
      (await t.pool.query('select last_used_at from api_tokens where id = $1', [token.id])).rows[0].last_used_at,
    ).not.toBeNull();
    // Only the owner can revoke it, and a stranger learns nothing.
    expect((await api.call('DELETE', `/api-tokens/${token.id}`, bob)).status).toBe(404);
    expect((await withToken(secret, '/recipes')).status).toBe(200);
    expect((await api.call('DELETE', `/api-tokens/${token.id}`, ann)).status).toBe(204);
    expect((await api.call('DELETE', `/api-tokens/${token.id}`, ann)).status).toBe(404);
    const res = await withToken(secret, '/recipes');
    expect(res.status).toBe(401);
    expect(
      ((await (await api.call('GET', '/api-tokens', ann)).json()) as typeof list).tokens.find((k) => k.id === token.id)
        ?.revokedAt,
    ).not.toBeNull();
  });

  test('creating needs a session, a name, a grantable scope and a sane expiry', async () => {
    expect((await api.call('POST', '/api-tokens', '', { name: 'x', scopes: ['recipes:read'] })).status).toBe(401);
    const bad = async (body: unknown, status: number): Promise<void> => {
      expect((await api.call('POST', '/api-tokens', ann, body)).status).toBe(status);
    };
    await bad({ name: '', scopes: ['recipes:read'] }, 400);
    await bad({ name: 'x', scopes: [] }, 400);
    await bad({ name: 'x', scopes: ['everything'] }, 400);
    await bad({ name: 'x', scopes: ['recipes:read', 'admin:all'] }, 400);
    await bad({ name: 'x', scopes: ['recipes:read'], expiresAt: new Date(Date.now() - 1000).toISOString() }, 400);
    await bad(
      { name: 'x', scopes: ['recipes:read'], expiresAt: new Date(Date.now() + 400 * 86_400_000).toISOString() },
      400,
    );
    const soon = await make('Soon', ann, { expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(new Date(soon.token.expiresAt).getTime() - Date.now()).toBeLessThan(86_400_000 + 5000);
  });

  test('a token is refused when unknown, malformed, expired, revoked, or its owner is deleted or banned', async () => {
    const check = async (secret: string): Promise<number> => (await withToken(secret, '/recipes')).status;
    expect(await check(`tnr_${'a'.repeat(43)}`)).toBe(401);
    expect(await check('tnr_short')).toBe(401);

    const old = await make('Old');
    await t.pool.query(`update api_tokens set expires_at = now() - interval '1 second' where id = $1`, [old.token.id]);
    expect(await check(old.secret)).toBe(401);

    const bobs = await make('Bobs', bob);
    expect(await check(bobs.secret)).toBe(200);
    await t.pool.query('update users set banned = true where id = $1', [await userId('Bob')]);
    expect(await check(bobs.secret)).toBe(401);
    await t.pool.query('update users set banned = false where id = $1', [await userId('Bob')]);
    expect(await check(bobs.secret)).toBe(200);

    const dan = await api.signUp('Dan');
    const dans = await make('Dans', dan);
    expect(await check(dans.secret)).toBe(200);
    await t.pool.query('delete from users where id = $1', [await userId('Dan')]);
    expect(await check(dans.secret)).toBe(401);
    expect((await t.pool.query('select 1 from api_tokens where id = $1', [dans.token.id])).rowCount).toBe(0);
  });

  test('routes that are not open to tokens refuse them, even with a valid session cookie alongside', async () => {
    const { secret } = await make('Closed');
    for (const [method, path] of [
      ['GET', '/api-tokens'],
      ['POST', '/api-tokens'],
      ['DELETE', `/api-tokens/${crypto.randomUUID()}`],
      ['GET', '/me/profile'],
      ['GET', '/me/export'],
      ['GET', '/admin/backup'],
      ['POST', '/admin/restore'],
      ['GET', '/households'],
      ['GET', '/recipes/' + ids.public + '/organisation'],
      ['POST', '/recipes'],
      ['PUT', `/recipes/${ids.public}/visibility`],
      ['GET', '/instance'],
      ['GET', '/nothing-here'],
    ] as const) {
      const res = await withToken(secret, path, method, api.app, { cookie: ann });
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
    const auth = await api.app.request('/api/auth/get-session', {
      headers: { authorization: `Bearer ${secret}`, origin: 'http://localhost:3000' },
    });
    expect(auth.status).toBe(403);
    // A token cannot make another token, nor change the account.
    expect((await t.pool.query(`select count(*)::int as n from api_tokens where name = 'x'`)).rows[0].n).toBe(0);
  });

  test('reads go through the same rules as for the person: a hidden recipe is a 404, never a 403', async () => {
    const annT = (await make('Ann reads')).secret;
    const bobT = (await make('Bob reads', bob)).secret;
    const cyT = (await make('Cy reads', cy)).secret;
    const status = async (secret: string, id: string | undefined): Promise<number> =>
      (await withToken(secret, `/recipes/${id}`)).status;
    expect([await status(annT, ids.private), await status(bobT, ids.private), await status(cyT, ids.private)]).toEqual([
      200, 404, 404,
    ]);
    expect([
      await status(annT, ids.followers),
      await status(bobT, ids.followers),
      await status(cyT, ids.followers),
    ]).toEqual([200, 200, 404]);
    expect([await status(annT, ids.public), await status(bobT, ids.public), await status(cyT, ids.public)]).toEqual([
      200, 200, 200,
    ]);
    // Engagement and lineage reads follow the same rule.
    for (const path of [`/engagement/recipes/${ids.private}`, `/lineage/recipes/${ids.private}`]) {
      expect((await withToken(cyT, path)).status).toBe(404);
    }
    expect((await withToken(cyT, `/engagement/recipes/${ids.public}`)).status).toBe(200);
    // The same body as the session sees.
    const viaToken = await (await withToken(cyT, `/recipes/${ids.public}`)).json();
    const viaCookie = await (await api.call('GET', `/recipes/${ids.public}`, cy)).json();
    expect(viaToken).toEqual(viaCookie);
    // Explore lists what a session lists, and never the private recipe.
    const explore = (await (await withToken(cyT, '/explore')).json()) as { items?: { name: string }[] };
    expect(JSON.stringify(explore)).not.toContain('Recipe private');
  });

  test('a token without the scope is refused', async () => {
    const { secret, token } = await make('Scopeless');
    await t.pool.query(`update api_tokens set scopes = '{}' where id = $1`, [token.id]);
    const res = await withToken(secret, '/recipes');
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toContain('recipes:read');
  });

  test('at most 20 live tokens per person; revoking frees a place', async () => {
    const eve = await api.signUp('Eve');
    const first = await make('t0', eve);
    // The rest straight into the table: making 20 through the API would meet the hourly creation limit.
    const owner = await userId('Eve');
    for (let i = 1; i < 20; i++) {
      await repo.insertApiToken(
        t.db,
        {
          id: crypto.randomUUID(),
          ownerUserId: owner,
          name: `t${i}`,
          prefix: 'tnr_xxxx',
          secretHash: `h${i}`,
          scopes: ['recipes:read'],
          expiresAt: null,
        },
        new Date(),
      );
    }
    const over = await api.call('POST', '/api-tokens', eve, { name: 'one more', scopes: ['recipes:read'] });
    expect(over.status).toBe(409);
    expect(((await over.json()) as { error: string }).error).toContain('20');
    expect((await api.call('DELETE', `/api-tokens/${first.token.id}`, eve)).status).toBe(204);
    expect((await api.call('POST', '/api-tokens', eve, { name: 'now ok', scopes: ['recipes:read'] })).status).toBe(201);
  });

  test('token creation is limited per person', async () => {
    const fay = await api.signUp('Fay');
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await api.call('POST', '/api-tokens', fay, { name: `n${i}`, scopes: ['recipes:read'] })).status);
    }
    expect(statuses.filter((s) => s === 201).length).toBe(10);
    expect(statuses.filter((s) => s === 429).length).toBe(2);
  });

  describe('per-token limits', () => {
    // Noon UTC today, a minute boundary, so the windows are easy to read.
    const base = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 12 * 3_600_000;
    let offset = 0;
    const now = (): number => base + offset;
    let limited: RecipeApi['app'];

    beforeAll(() => {
      limited = recipeApi(t, { apiTokens: { enabled: true, maxDays: 365, limits: { minute: 3, day: 5 }, now } }).app;
    });

    test('3 a minute and 5 a day, counted in Postgres, with RateLimit-* headers and Retry-After', async () => {
      const { secret, token } = await make('Limited', gus);
      const hit = (): Promise<Response> => Promise.resolve(withToken(secret, '/recipes', 'GET', limited));
      const first = await hit();
      expect(first.status).toBe(200);
      expect(first.headers.get('RateLimit-Limit')).toBe('3');
      expect(first.headers.get('RateLimit-Remaining')).toBe('2');
      expect(first.headers.get('RateLimit-Reset')).toBe('60');
      expect((await hit()).headers.get('RateLimit-Remaining')).toBe('1');
      expect((await hit()).headers.get('RateLimit-Remaining')).toBe('0');
      const refused = await hit();
      expect(refused.status).toBe(429);
      expect(refused.headers.get('Retry-After')).toBe('60');
      expect(refused.headers.get('RateLimit-Remaining')).toBe('0');
      const rows = (
        await t.pool.query('select window_kind, count from api_token_usage where token_id = $1 order by window_kind', [
          token.id,
        ])
      ).rows;
      expect(rows.map((r) => [r.window_kind, Number(r.count)])).toEqual([
        ['day', 4],
        ['minute', 4],
      ]);

      offset += 61_000; // the next minute: the minute window starts over, the day window does not
      const next = await hit();
      expect(next.status).toBe(200);
      // The headers describe the tighter window: now the day's last request.
      expect(next.headers.get('RateLimit-Limit')).toBe('5');
      expect(next.headers.get('RateLimit-Remaining')).toBe('0');
      expect(Number(next.headers.get('RateLimit-Reset'))).toBeGreaterThan(3600);
      const last = await hit(); // the 6th of the day: over, though only the 2nd of its minute
      expect(last.status).toBe(429);
      expect(Number(last.headers.get('Retry-After'))).toBeGreaterThan(3600);
      expect(await (await hit()).json()).toEqual({ error: 'Too many requests. Try again in a moment.' });

      offset += 86_400_000; // tomorrow
      expect((await hit()).status).toBe(200);
    });

    test('each token has its own count, and the limit follows the token, not the person', async () => {
      const a = await make('A', gus);
      const b = await make('B', gus);
      for (let i = 0; i < 4; i++) await withToken(a.secret, '/recipes', 'GET', limited);
      expect((await withToken(a.secret, '/recipes', 'GET', limited)).status).toBe(429);
      expect((await withToken(b.secret, '/recipes', 'GET', limited)).status).toBe(200);
      // The session is not counted against tokens.
      expect((await api.call('GET', '/recipes', gus)).status).toBe(200);
    });

    test('0 switches a limit off', async () => {
      const open = recipeApi(t, { apiTokens: { enabled: true, maxDays: 365, limits: { minute: 0, day: 0 }, now } }).app;
      const { secret, token } = await make('Unlimited', gus);
      for (let i = 0; i < 8; i++) expect((await withToken(secret, '/recipes', 'GET', open)).status).toBe(200);
      expect((await withToken(secret, '/recipes', 'GET', open)).headers.get('RateLimit-Limit')).toBeNull();
      expect((await t.pool.query('select 1 from api_token_usage where token_id = $1', [token.id])).rowCount).toBe(0);
    });

    test('old windows are swept, new ones are kept', async () => {
      const { token } = await make('Sweeper', gus);
      const old = new Date(base - 3 * 86_400_000);
      await t.pool.query(
        `insert into api_token_usage values ($1, 'minute', $2, 5), ($1, 'day', $2, 5), ($1, 'minute', $3, 5)`,
        [token.id, old, new Date(base)],
      );
      await repo.sweepTokenWindows(t.db, new Date(base - 2 * 86_400_000), new Date(base - 35 * 86_400_000));
      const left = (
        await t.pool.query('select window_kind, window_start from api_token_usage where token_id = $1', [token.id])
      ).rows;
      expect(left.map((r) => r.window_kind).sort()).toEqual(['day', 'minute']);
    });
  });

  describe('switched off', () => {
    test('nothing can be made and a bearer header is ignored', async () => {
      const { secret } = await make('Before', gus);
      const off = recipeApi(t, { apiTokens: { enabled: false, maxDays: 365, limits: { minute: 0, day: 0 } } });
      const res = await off.call('POST', '/api-tokens', gus, { name: 'x', scopes: ['recipes:read'] });
      expect(res.status).toBe(404);
      expect(((await (await off.call('GET', '/api-tokens', gus)).json()) as { enabled: boolean }).enabled).toBe(false);
      expect((await withToken(secret, '/recipes', 'GET', off.app)).status).toBe(401);
      // A public recipe is still readable as a visitor, with or without the header.
      expect((await withToken(secret, `/recipes/${ids.public}`, 'GET', off.app)).status).toBe(200);
      expect((await withToken(secret, `/recipes/${ids.followers}`, 'GET', off.app)).status).toBe(404);
    });
  });
});
