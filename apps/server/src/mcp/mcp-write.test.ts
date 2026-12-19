import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { API_TOKEN_SCOPES, type ApiTokenScope } from '@tanoor/core/tokens';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { ROUTE_POLICY, SESSION_ONLY } from '@/tokens/route-policy';
import { MAX_BODY_BYTES } from './routes';
import { requestFor, TOOLS, toolsFor } from './tools';

test('every tool names a route the policy gives its scope, so no tool can sit on a session-only route', () => {
  const names = TOOLS.map((t) => t.name);
  expect(new Set(names).size).toBe(names.length);
  for (const t of TOOLS) {
    expect([t.name, ROUTE_POLICY[t.route]]).toEqual([t.name, t.scope]);
    expect(ROUTE_POLICY[t.route]).not.toBe(SESSION_ONLY);
    // Every :param of the route is an argument, and a request builds from sample arguments.
    const params = [...t.route.matchAll(/:(\w+)/g)].map((m) => m[1] as string);
    for (const p of params) expect(Object.keys(t.schema.shape)).toContain(p);
    const sample = Object.fromEntries(params.map((p) => [p, 'x']));
    expect(requestFor(t, sample).path).not.toContain(':');
  }
  // The write scopes are all there, and tools for routes that stay with the session are not.
  expect(new Set(TOOLS.map((t) => t.scope))).toEqual(
    new Set([
      'recipes:read',
      'recipes:write',
      'library:read',
      'library:write',
      'planner:read',
      'planner:write',
      'profile:read',
    ]),
  );
  for (const gone of [
    'delete_recipe',
    'import_recipe',
    'report_recipe',
    'follow_user',
    'upload_media',
    'delete_account',
  ])
    expect(names).not.toContain(gone);
  expect(toolsFor([])).toEqual([]);
  expect(API_TOKEN_SCOPES.length).toBe(7);
});

interface Rpc {
  id: number | string | null;
  // biome-ignore lint/suspicious/noExplicitAny: test responses are inspected loosely
  result?: Record<string, any>;
  error?: { code: number; message: string };
}

describe.skipIf(!testDatabaseUrl)('MCP write tools', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  const key: Record<string, string> = {};

  // A cook may hold only a few live tokens, so a token is made once per cook and scope set.
  const made = new Map<string, string>();
  const token = async (cookie: string, scopes: readonly ApiTokenScope[], app = api): Promise<string> => {
    const k = `${cookie}|${scopes.join()}|${app === api}`;
    const kept = made.get(k);
    if (kept) return kept;
    const res = await app.call('POST', '/api-tokens', cookie, { name: `T ${scopes.length} ${scopes[0]}`, scopes });
    const secret = ((await res.json()) as { secret: string }).secret;
    made.set(k, secret);
    return secret;
  };
  const rpc = async (secret: string, method: string, params?: unknown, app: RecipeApi['app'] = api.app): Promise<Rpc> =>
    (await (
      await app.request('/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      })
    ).json()) as Rpc;
  const call = (secret: string, name: string, args: unknown, app?: RecipeApi['app']): Promise<Rpc> =>
    rpc(secret, 'tools/call', { name, arguments: args }, app);
  // biome-ignore lint/suspicious/noExplicitAny: test responses are inspected loosely
  const ok = async (secret: string, name: string, args: unknown): Promise<Record<string, any>> => {
    const r = await call(secret, name, args);
    if (r.result?.isError || r.error) throw new Error(`${name}: ${JSON.stringify(r.result ?? r.error)}`);
    return r.result?.structuredContent;
  };
  const rest = async (secret: string, method: string, path: string, body?: unknown): Promise<Response> =>
    await api.app.request(`/api${path}`, {
      method,
      headers: { authorization: `Bearer ${secret}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    await repo.updateInstanceSettings(t.db, { social: true });
  });
  afterAll(() => t.drop());

  test('tools/list shows a token only the tools of its scopes, with honest annotations', async () => {
    const some = await token(ann, ['library:read', 'planner:write']);
    const list = ((await rpc(some, 'tools/list')).result?.tools ?? []) as {
      name: string;
      annotations: Record<string, boolean>;
      _meta: Record<string, string>;
    }[];
    expect(list.map((x) => x.name).sort()).toEqual(
      TOOLS.filter((x) => x.scope === 'library:read' || x.scope === 'planner:write')
        .map((x) => x.name)
        .sort(),
    );
    const by = (n: string) => list.find((x) => x.name === n);
    expect(by('list_collections')?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(by('remove_meal_plan_entry')?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(by('create_shopping_list')?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(by('add_meal_plan_entry')?._meta['tanoor/scope']).toBe('planner:write');
    const all = await token(ann, API_TOKEN_SCOPES);
    const every = (await rpc(all, 'tools/list')).result?.tools as unknown[];
    expect(every.length).toBe(TOOLS.length);
    // A hidden tool is unknown, and so is a tool for a route that stays with the session.
    expect((await call(some, 'create_recipe', {})).error?.code).toBe(-32602);
    expect((await call(all, 'delete_recipe', { id: crypto.randomUUID() })).error?.code).toBe(-32602);
  });

  test('recipes:write tools create, update, publish, remix, comment, vote and rate', async () => {
    const w = await token(ann, ['recipes:write', 'recipes:read']);
    const created = await ok(w, 'create_recipe', recipeBody({ name: 'Tool soup' }));
    expect(created.visibility).toBe('private');
    key.recipe = created.id;
    const edited = await ok(w, 'update_recipe', {
      ...recipeBody({ name: 'Tool soup 2' }),
      id: created.id,
      version: created.version,
    });
    expect(edited.name).toBe('Tool soup 2');
    // A stale version is the API's own 409, as a tool error.
    const stale = await call(w, 'update_recipe', { ...recipeBody(), id: created.id, version: created.version });
    expect(stale.result?.structuredContent.status).toBe(409);
    expect((await ok(w, 'set_recipe_visibility', { id: created.id, visibility: 'public' })).visibility).toBe('public');
    expect((await call(w, 'set_recipe_visibility', { id: created.id, visibility: 'nope' })).result?.isError).toBe(true);

    const b = await token(bob, ['recipes:write', 'recipes:read']);
    const comment = await ok(b, 'add_comment', { id: created.id, text: 'Lovely' });
    expect(comment).toBeDefined();
    await ok(b, 'vote_on_recipe', { id: created.id, value: 1 });
    await ok(b, 'rate_recipe', { id: created.id, rating: 4, text: 'Good' });
    const seen = await ok(b, 'get_recipe_engagement', { id: created.id });
    expect(seen.upvoteCount).toBe(1);
    expect(seen.ratingCount).toBe(1);
    expect(seen.comments[0].text).toBe('Lovely');
    const remix = await ok(b, 'remix_recipe', { id: created.id });
    expect(remix.visibility).toBe('private');
    expect(remix.isOwner).toBe(true);
  });

  test("owner rules hold: no editing or publishing another cook's recipe, and private stays not found", async () => {
    const b = await token(bob, ['recipes:write']);
    const body = { ...recipeBody({ name: 'Hijack' }), version: 2 };
    for (const [name, args, route, method, rbody] of [
      ['update_recipe', { ...body, id: key.recipe }, `/recipes/${key.recipe}`, 'PUT', body],
      [
        'set_recipe_visibility',
        { id: key.recipe, visibility: 'private' },
        `/recipes/${key.recipe}/visibility`,
        'PUT',
        { visibility: 'private' },
      ],
    ] as const) {
      const viaRest = await rest(b, method, route, rbody);
      expect([403, 404]).toContain(viaRest.status);
      const via = await call(b, name, args);
      expect(via.result?.isError).toBe(true);
      expect(via.result?.structuredContent.status).toBe(viaRest.status);
    }
    const priv = await ok(await token(ann, ['recipes:write']), 'create_recipe', recipeBody({ name: 'Secret' }));
    for (const [name, args] of [
      ['remix_recipe', { id: priv.id }],
      ['add_comment', { id: priv.id, text: 'hi' }],
      ['vote_on_recipe', { id: priv.id, value: 1 }],
    ] as const)
      expect((await call(b, name, args)).result?.structuredContent.status).toBe(404);
  });

  test('library tools: collections, favourites, labels and cooking notes', async () => {
    const w = await token(ann, ['library:write', 'library:read']);
    const col = (await (await api.call('POST', '/collections', ann, { name: 'Weeknight' })).json()) as { id: string };
    const tag = (await (await api.call('POST', '/tags', ann, { name: 'Quick' })).json()) as { id: string };
    const cat = (await (await api.call('POST', '/categories', ann, { name: 'Soups' })).json()) as { id: string };
    expect((await ok(w, 'list_collections', {})).items.map((c: { name: string }) => c.name)).toEqual(['Weeknight']);
    expect((await ok(w, 'list_tags', {})).items[0].name).toBe('Quick');
    expect((await ok(w, 'list_categories', {})).items[0].name).toBe('Soups');
    await ok(w, 'add_to_collection', { id: col.id, recipeId: key.recipe });
    expect((await ok(w, 'list_collections', {})).items[0].recipeCount).toBe(1);
    const gone = await ok(w, 'remove_from_collection', { id: col.id, recipeId: key.recipe });
    expect(gone).toBeDefined();
    expect((await ok(w, 'list_collections', {})).items[0].recipeCount).toBe(0);
    await ok(w, 'favourite_recipe', { id: key.recipe });
    await ok(w, 'set_recipe_labels', { id: key.recipe, categoryId: cat.id, tagIds: [tag.id] });
    const org = (await (await api.call('GET', `/recipes/${key.recipe}/organisation`, ann)).json()) as {
      isFavourite: boolean;
      tags: unknown[];
    };
    expect(org.isFavourite).toBe(true);
    expect(org.tags.length).toBe(1);
    await ok(w, 'unfavourite_recipe', { id: key.recipe });
    await ok(w, 'set_cooking_note', { id: key.recipe, text: 'Less salt' });
    expect((await ok(w, 'get_cooking_note', { id: key.recipe })).text).toBe('Less salt');
    // Another cook's collection is not theirs to change.
    const b = await token(bob, ['library:write']);
    expect((await call(b, 'add_to_collection', { id: col.id, recipeId: key.recipe })).result?.isError).toBe(true);
  });

  test('planner tools: meals, shopping lists and a list from the plan', async () => {
    const w = await token(ann, ['planner:write', 'planner:read', 'library:read']);
    const entry = await ok(w, 'add_meal_plan_entry', {
      startDate: '2027-03-01',
      mealSlot: 'dinner',
      recipeId: key.recipe,
      householdId: null,
    });
    const plan = await ok(w, 'get_meal_plan', { from: '2027-03-01', to: '2027-03-07' });
    expect(plan.items.length).toBe(1);
    const moved = await ok(w, 'update_meal_plan_entry', {
      id: entry.id,
      version: entry.version,
      startDate: '2027-03-02',
    });
    expect(moved.startDate).toBe('2027-03-02');
    const list = await ok(w, 'create_shopping_list', { name: 'Weekend' });
    await ok(w, 'add_shopping_item', { id: list.id, name: 'Milk', quantity: { value: 2 }, unitText: 'l' });
    expect((await ok(w, 'get_shopping_list', { id: list.id })).itemListElement.length).toBe(1);
    const fromPlan = await ok(w, 'shopping_list_from_plan', { name: 'Week', from: '2027-03-01', to: '2027-03-07' });
    expect(fromPlan.itemCount).toBeGreaterThan(0);
    expect((await ok(w, 'list_shopping_lists', {})).items.length).toBe(2);
    await ok(w, 'remove_meal_plan_entry', { id: moved.id, version: moved.version });
    expect((await ok(w, 'get_meal_plan', { from: '2027-03-01', to: '2027-03-07' })).items).toEqual([]);
    // Another cook's list is not found.
    const b = await token(bob, ['planner:read']);
    expect((await call(b, 'get_shopping_list', { id: list.id })).result?.structuredContent.status).toBe(404);
  });

  test('profile:read returns the own profile', async () => {
    const p = await token(ann, ['profile:read']);
    const r = await call(p, 'get_my_profile', {});
    expect(r.result?.isError).toBeUndefined();
  });

  test('bad arguments are tool errors that make no API call; the 64 KB cap applies to writes', async () => {
    const w = await token(ann, ['recipes:write']);
    const bad = await call(w, 'create_recipe', { name: 'x' });
    expect(bad.result?.isError).toBe(true);
    expect(bad.result?.content[0].text).toContain('Invalid arguments');
    const big = await api.app.request('/api/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${w}` },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'create_recipe', arguments: recipeBody({ description: 'x'.repeat(MAX_BODY_BYTES) }) },
      }),
    });
    expect(big.status).toBe(413);
  });

  test('a write tool counts once and the minute cap comes back with a retry hint', async () => {
    const base = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 12 * 3_600_000;
    const limited = recipeApi(t, {
      apiTokens: { enabled: true, maxDays: 365, limits: { minute: 2, day: 100 }, now: () => base },
    });
    const w = await token(bob, ['recipes:write'], limited);
    const id = crypto.randomUUID();
    for (let i = 0; i < 2; i++)
      expect((await call(w, 'vote_on_recipe', { id, value: 1 }, limited.app)).result?.structuredContent.status).toBe(
        404,
      );
    const over = await call(w, 'vote_on_recipe', { id, value: 1 }, limited.app);
    expect(over.result?.structuredContent.status).toBe(429);
    expect(over.result?.structuredContent.retryAfterSeconds).toBe(60);
  });
});
