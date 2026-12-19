import { expect, test } from 'bun:test';
import { API_TOKEN_SCOPES } from '@tanoor/core/tokens';
import { createApp } from '@/http';
import { ANY_TOKEN, ROUTE_POLICY, type RoutePolicy, routeLookup, SESSION_ONLY } from './route-policy';

// Every endpoint the API declares, as `METHOD path` without the /api prefix: the OpenAPI document's operations
// plus the document itself. (app.routes also lists middleware registered with `on` for methods that have no
// handler, and /api/auth/*, which tokens never reach.)
const app = createApp({ ping: async () => {} });
const doc = app.getOpenAPIDocument({ openapi: '3.1.0', info: { title: 'Tanoor API', version: '0' } });
const endpoints = [
  'GET /openapi.json',
  // The MCP endpoint is not in the OpenAPI document (it is JSON-RPC, not REST) and exists only when MCP is on.
  'GET /mcp',
  'POST /mcp',
  ...Object.entries(doc.paths ?? {}).flatMap(([path, ops]) =>
    Object.keys(ops as object).map(
      (m) => `${m.toUpperCase()} ${path.slice('/api'.length).replace(/\{(\w+)\}/g, ':$1')}`,
    ),
  ),
].sort();

test('every route is either given a scope or marked session-only: a new route is closed to tokens until someone decides', () => {
  expect(endpoints.length).toBeGreaterThan(100);
  const undecided = endpoints.filter((e) => !(e in ROUTE_POLICY));
  expect(undecided).toEqual([]);
});

test('the policy lists no route that no longer exists, and only known scopes', () => {
  expect(Object.keys(ROUTE_POLICY).filter((k) => !endpoints.includes(k))).toEqual([]);
  for (const policy of Object.values(ROUTE_POLICY)) {
    expect([...API_TOKEN_SCOPES, SESSION_ONLY, ANY_TOKEN]).toContain(policy);
  }
});

test('account, token, admin, household, calendar and backup routes are session-only', () => {
  const closed = /^[A-Z]+ \/(api-tokens|admin|me\/|households|household-invites|grants|calendar-connections|openapi)/;
  const open = endpoints.filter((e) => closed.test(e) && ROUTE_POLICY[e] !== SESSION_ONLY);
  expect(open).toEqual([]);
});

test('only reads are open to tokens so far', () => {
  const open = Object.entries(ROUTE_POLICY).filter(([k, p]) => p !== SESSION_ONLY && k !== 'POST /mcp');
  expect(open.length).toBeGreaterThan(0);
  expect(open.filter(([k]) => !k.startsWith('GET '))).toEqual([]);
  expect(open.filter(([, p]) => p !== 'recipes:read' && p !== ANY_TOKEN)).toEqual([]);
});

test('each route is found as itself, so none is shadowed by another with a different policy', async () => {
  const lookup = routeLookup(
    app.routes
      .filter((r) => r.path.startsWith('/api/'))
      .map((r) => ({ method: r.method, path: r.path.slice('/api'.length) })),
  );
  for (const e of endpoints.filter((x) => !x.endsWith(' /mcp'))) {
    const [method = '', path = ''] = e.split(' ');
    const found = await lookup(method, path.replace(/:\w+/g, 'x1'));
    expect(found).toBeDefined();
    expect(ROUTE_POLICY[found ?? '']).toBe(ROUTE_POLICY[e] as RoutePolicy);
  }
  expect(await lookup('GET', '/nothing/here')).toBeUndefined();
});
