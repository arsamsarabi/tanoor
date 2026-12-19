import { expect, test } from 'bun:test';
import { API_TOKEN_SCOPES, GRANTABLE_SCOPES } from '@tanoor/core/tokens';
import { ANY_TOKEN, ROUTE_POLICY, SESSION_ONLY } from '@/tokens';
import { createApp } from './app';
import { API_VERSION } from './public-openapi';

const PATH = '/api/openapi-tokens.json';
const METHODS = ['get', 'put', 'post', 'patch', 'delete'];
type Doc = {
  openapi: string;
  info: { version: string };
  servers: { url: string }[];
  paths: Record<string, Record<string, { security: { bearerAuth: string[] }[]; 'x-required-scope': string }>>;
  components: { securitySchemes: { bearerAuth: { scheme: string } }; responses: Record<string, unknown> };
};
const fetchDoc = async (): Promise<{ res: Response; doc: Doc }> => {
  const res = await createApp({ ping: async () => {} }).request(PATH);
  return { res, doc: (await res.json()) as Doc };
};

test('the token document lists exactly the operations the route policy gives a scope, each with that scope', async () => {
  const { doc } = await fetchDoc();
  const listed = Object.entries(doc.paths).flatMap(([path, ops]) =>
    Object.entries(ops).map(([m, op]) => ({
      key: `${m.toUpperCase()} ${path.replace(/^\/api/, '').replace(/\{(\w+)\}/g, ':$1')}`,
      op,
    })),
  );
  const expected = Object.entries(ROUTE_POLICY)
    .filter(([, p]) => p !== SESSION_ONLY && p !== ANY_TOKEN)
    .map(([k]) => k)
    .sort();
  expect(listed.map((l) => l.key).sort()).toEqual(expected);
  for (const { key, op } of listed) {
    expect(op['x-required-scope']).toBe(ROUTE_POLICY[key] as string);
    expect(op.security).toEqual([{ bearerAuth: [ROUTE_POLICY[key] as string] }]);
  }
});

test('the token document is a well-formed OpenAPI 3.1 document with version, server, bearer scheme and error responses', async () => {
  const { doc } = await fetchDoc();
  expect(doc.openapi).toBe('3.1.0');
  expect(doc.info.version).toBe(API_VERSION);
  expect(API_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  expect(doc.servers[0]?.url).toMatch(/^https?:\/\//);
  expect(doc.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
  for (const name of ['Unauthorized', 'Forbidden', 'TooManyRequests'])
    expect(doc.components.responses[name]).toBeDefined();
  // Every $ref points at something that exists.
  const refs = [...JSON.stringify(doc).matchAll(/"\$ref":"#\/([^"]+)"/g)].map((m) => m[1] ?? '');
  expect(refs.length).toBeGreaterThan(0);
  for (const ref of refs) {
    const target = ref.split('/').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], doc);
    expect(target).toBeDefined();
  }
  for (const ops of Object.values(doc.paths)) for (const m of Object.keys(ops)) expect(METHODS).toContain(m);
});

test('the document is public and cacheable: ETag, and a matching If-None-Match answers 304', async () => {
  const app = createApp({ ping: async () => {} });
  const res = await app.request(PATH);
  const tag = res.headers.get('etag');
  expect(tag).toBeTruthy();
  expect(res.headers.get('cache-control')).toContain('max-age');
  expect((await app.request(PATH, { headers: { 'If-None-Match': tag ?? '' } })).status).toBe(304);
});

test('the full document is unchanged: it still lists session-only operations', async () => {
  const res = await createApp({ ping: async () => {} }).request('/api/openapi.json');
  const doc = (await res.json()) as { paths: Record<string, unknown> };
  expect(doc.paths['/households']).toBeDefined();
});

test('TANOOR_API_TOKENS off: the token document is a 404', async () => {
  const app = createApp({
    ping: async () => {},
    apiTokens: { enabled: false, maxDays: 365, limits: { minute: 1, day: 1 } },
  });
  expect((await app.request(PATH)).status).toBe(404);
});

test('the API guide has a scopes row for every scope, marked Available exactly when it can be granted', async () => {
  const guide = await Bun.file(`${import.meta.dir}/../../../../docs/api/README.md`).text();
  for (const scope of API_TOKEN_SCOPES) {
    const row = guide.split('\n').find((l) => l.startsWith(`| \`${scope}\` |`));
    expect(row).toBeDefined();
    expect(row?.includes('| Available |')).toBe(GRANTABLE_SCOPES.includes(scope));
  }
});
