import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { MAX_BODY_BYTES } from './routes';
import * as tools from './tools';

interface Rpc {
  jsonrpc: string;
  id: number | string | null;
  // biome-ignore lint/suspicious/noExplicitAny: test responses are inspected loosely
  result?: Record<string, any>;
  error?: { code: number; message: string };
}

describe.skipIf(!testDatabaseUrl)('MCP over HTTP', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let gus = '';
  const ids: Record<string, string> = {};

  const make = async (cookie: string, name = 'MCP'): Promise<{ secret: string; id: string }> => {
    const res = await api.call('POST', '/api-tokens', cookie, { name, scopes: ['recipes:read'] });
    const body = (await res.json()) as { secret: string; token: { id: string } };
    return { secret: body.secret, id: body.token.id };
  };
  const post = (
    secret: string | null,
    body: unknown,
    app: RecipeApi['app'] = api.app,
    extra: Record<string, string> = {},
  ) =>
    app.request('/api/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(secret ? { authorization: `Bearer ${secret}` } : {}),
        ...extra,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const rpc = async (secret: string, method: string, params?: unknown, app?: RecipeApi['app']): Promise<Rpc> =>
    (await (await post(secret, { jsonrpc: '2.0', id: 1, method, params }, app)).json()) as Rpc;
  const call = (secret: string, name: string, args: unknown, app?: RecipeApi['app']): Promise<Rpc> =>
    rpc(secret, 'tools/call', { name, arguments: args }, app);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    gus = await api.signUp('Gus');
    await repo.updateInstanceSettings(t.db, { social: true });
    for (const visibility of ['private', 'public']) {
      const res = await api.call('POST', '/recipes', ann, recipeBody({ name: `Recipe ${visibility}` }));
      ids[visibility] = ((await res.json()) as { id: string }).id;
      if (visibility !== 'private')
        await api.call('PUT', `/recipes/${ids[visibility]}/visibility`, ann, { visibility });
    }
  });
  afterAll(() => t.drop());

  test('initialize, initialized, ping, tools/list and a tool call work with a real token', async () => {
    const { secret } = await make(ann);
    const init = await rpc(secret, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'x', version: '1' },
    });
    expect(init.result?.protocolVersion).toBe('2025-03-26');
    expect(init.result?.serverInfo.name).toBe('tanoor');
    expect((await rpc(secret, 'initialize', { protocolVersion: '1999-01-01' })).result?.protocolVersion).toBe(
      '2025-06-18',
    );
    const note = await post(secret, { jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(note.status).toBe(202);
    expect((await rpc(secret, 'ping')).result).toEqual({});
    const list = await rpc(secret, 'tools/list');
    const names = ((list.result?.tools ?? []) as { name: string; annotations: { readOnlyHint: boolean } }[]).map(
      (x) => x.name,
    );
    expect(names).toEqual([
      'search_recipes',
      'explore_recipes',
      'get_recipe',
      'get_recipe_family_tree',
      'get_recipe_engagement',
    ]);

    const got = await call(secret, 'get_recipe', { id: ids.private });
    expect(got.result?.isError).toBeUndefined();
    expect(got.result?.structuredContent.name).toBe('Recipe private');
    expect(JSON.parse(got.result?.content[0].text).name).toBe('Recipe private');
    const found = await call(secret, 'search_recipes', { q: 'lentil' });
    expect(found.result?.structuredContent.items.length).toBe(2);
    const explore = await call(secret, 'explore_recipes', { show: 'everyone', sort: 'newest' });
    expect(explore.result?.structuredContent.items.map((r: { name: string }) => r.name)).toEqual(['Recipe public']);
    expect((await call(secret, 'get_recipe_family_tree', { id: ids.public })).result?.isError).toBeUndefined();
    expect((await call(secret, 'get_recipe_engagement', { id: ids.public })).result?.isError).toBeUndefined();
  });

  test('no token, a made-up, expired or revoked token, and a cookie session are all 401', async () => {
    const body = { jsonrpc: '2.0', id: 1, method: 'ping' };
    expect((await post(null, body)).status).toBe(401);
    expect((await post(`tnr_${'a'.repeat(43)}`, body)).status).toBe(401);
    const cookie = await api.app.request('/api/mcp', {
      method: 'POST',
      headers: { cookie: ann, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(cookie.status).toBe(401);
    const old = await make(ann, 'Old');
    await t.pool.query(`update api_tokens set expires_at = now() - interval '1 second' where id = $1`, [old.id]);
    expect((await post(old.secret, body)).status).toBe(401);
    const gone = await make(ann, 'Gone');
    expect((await post(gone.secret, body)).status).toBe(200);
    await api.call('DELETE', `/api-tokens/${gone.id}`, ann);
    expect((await post(gone.secret, body)).status).toBe(401);
  });

  test('a token without the scope sees no tools and the tool is unknown; the API call is refused anyway', async () => {
    const { secret, id } = await make(ann, 'Bare');
    await t.pool.query(`update api_tokens set scopes = '{}' where id = $1`, [id]);
    expect((await rpc(secret, 'tools/list')).result?.tools).toEqual([]);
    expect((await call(secret, 'get_recipe', { id: ids.public })).error?.code).toBe(-32602);
    // What the endpoint would do for a tool it did not hide: the inner request meets the scope check.
    const get = tools.TOOLS.find((x) => x.name === 'get_recipe');
    if (!get) throw new Error('get_recipe is missing');
    const res = await tools.runTool(get, { id: ids.public }, (m, p) =>
      api.app.request(p, { method: m, headers: { authorization: `Bearer ${secret}` } }),
    );
    expect(res.isError).toBe(true);
    expect(res.structuredContent?.status).toBe(403);
    expect(res.content[0]?.text).toContain('recipes:read');
  });

  test('a private recipe is 404 through MCP exactly as through REST', async () => {
    const { secret } = await make(bob);
    const rest = await api.app.request(`/api/recipes/${ids.private}`, {
      headers: { authorization: `Bearer ${secret}` },
    });
    expect(rest.status).toBe(404);
    const res = await call(secret, 'get_recipe', { id: ids.private });
    expect(res.result?.isError).toBe(true);
    expect(res.result?.structuredContent).toEqual({
      error: ((await rest.json()) as { error: string }).error,
      status: 404,
    });
    expect((await call(secret, 'get_recipe_family_tree', { id: ids.private })).result?.structuredContent.status).toBe(
      404,
    );
    const lib = await call(secret, 'search_recipes', {});
    expect(lib.result?.structuredContent.items).toEqual([]);
  });

  test('bad tool input is a tool error; unknown tool, method and malformed JSON-RPC use JSON-RPC codes; batches are refused', async () => {
    const { secret } = await make(gus);
    expect((await call(secret, 'get_recipe', { id: 'nope' })).result?.isError).toBe(true);
    expect((await call(secret, 'search_recipes', { surprise: 1 })).result?.isError).toBe(true);
    expect((await call(secret, 'delete_recipe', {})).error?.code).toBe(-32602);
    expect((await rpc(secret, 'resources/list')).error?.code).toBe(-32601);
    const junk = await post(secret, '{nope');
    expect(junk.status).toBe(400);
    expect(((await junk.json()) as Rpc).error?.code).toBe(-32700);
    expect(((await (await post(secret, { hello: 1 })).json()) as Rpc).error?.code).toBe(-32600);
    const batch = await post(secret, [{ jsonrpc: '2.0', id: 1, method: 'ping' }]);
    expect(batch.status).toBe(400);
    expect(((await batch.json()) as Rpc).error?.code).toBe(-32600);
    const big = await post(
      secret,
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(MAX_BODY_BYTES) } }),
    );
    expect(big.status).toBe(413);
    const get = await api.app.request('/api/mcp', { headers: { authorization: `Bearer ${secret}` } });
    expect(get.status).toBe(405);
  });

  test('a tool call counts once against the token; the minute cap comes back as a tool error with a retry hint', async () => {
    const base = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 12 * 3_600_000;
    const limited = recipeApi(t, {
      apiTokens: { enabled: true, maxDays: 365, limits: { minute: 3, day: 100 }, now: () => base },
    }).app;
    const { secret, id } = await make(gus, 'Limited');
    expect((await rpc(secret, 'initialize', {}, limited)).result).toBeDefined();
    expect((await rpc(secret, 'tools/list', {}, limited)).result).toBeDefined();
    const count = async (): Promise<number> =>
      Number(
        (
          await t.pool.query(
            `select coalesce(sum(count), 0) as n from api_token_usage where token_id = $1 and window_kind = 'minute'`,
            [id],
          )
        ).rows[0].n,
      );
    expect(await count()).toBe(0);
    for (let i = 1; i <= 3; i++) {
      expect((await call(secret, 'search_recipes', {}, limited)).result?.isError).toBeUndefined();
      expect(await count()).toBe(i);
    }
    const over = await call(secret, 'search_recipes', {}, limited);
    expect(over.result?.isError).toBe(true);
    expect(over.result?.structuredContent.status).toBe(429);
    expect(over.result?.structuredContent.retryAfterSeconds).toBe(60);
    expect(over.result?.content[0].text).toContain('Retry after 60 seconds');
  });

  test('the global limiter applies to the endpoint', async () => {
    const guarded = recipeApi(t, { rateLimit: { user: 2, anon: 2 } }).app;
    const { secret } = await make(gus, 'Global');
    expect((await post(secret, { jsonrpc: '2.0', id: 1, method: 'ping' }, guarded)).status).toBe(200);
    expect((await post(secret, { jsonrpc: '2.0', id: 1, method: 'ping' }, guarded)).status).toBe(200);
    expect((await post(secret, { jsonrpc: '2.0', id: 1, method: 'ping' }, guarded)).status).toBe(429);
  });

  test('TANOOR_API_TOKENS or TANOOR_MCP off makes the endpoint a 404', async () => {
    const { secret } = await make(gus, 'Off');
    const body = { jsonrpc: '2.0', id: 1, method: 'ping' };
    const noTokens = recipeApi(t, { apiTokens: { enabled: false, maxDays: 365, limits: { minute: 0, day: 0 } } }).app;
    expect((await post(secret, body, noTokens)).status).toBe(404);
    const noMcp = recipeApi(t, { mcpEnabled: false }).app;
    expect((await post(secret, body, noMcp)).status).toBe(404);
    expect((await post(secret, body)).status).toBe(200);
  });
});
