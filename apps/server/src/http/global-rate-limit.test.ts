import { afterEach, describe, expect, test } from 'bun:test';
import { createHash, createHmac } from 'node:crypto';
import { freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { Hono } from 'hono';
import { testAuth } from '@/testing';
import { createApp } from './app';
import { globalRateLimit, sessionKey } from './global-rate-limit';
import { createLimiter } from './rate-limit';

const SECRET = 'x'.repeat(32);
const signed = (token: string, secret = SECRET): string =>
  `better-auth.session_token=${encodeURIComponent(`${token}.${createHmac('sha256', secret).update(token).digest('base64')}`)}`;

interface Setup {
  app: Hono;
  tick: (ms: number) => void;
}
const setup = (opts: { user?: number; anon?: number; trustedProxy?: boolean } = {}): Setup => {
  let t = 0;
  const app = new Hono();
  app.use(
    '/api/*',
    globalRateLimit(
      { user: opts.user ?? 3, anon: opts.anon ?? 2, sessionSecret: SECRET, now: () => t },
      opts.trustedProxy,
    ),
  );
  app.all('/api/*', (c) => c.json({ ok: true }));
  return { app, tick: (ms) => (t += ms) };
};
const get = (app: Hono, path: string, headers: Record<string, string> = {}): Promise<Response> =>
  Promise.resolve(app.request(path, { headers }));

afterEach(() => {
  delete process.env.TANOOR_CLIENT_IP_HEADER;
});

describe('globalRateLimit', () => {
  test('signed-out traffic is limited per address, with 429 shape, Retry-After and RateLimit headers', async () => {
    const { app, tick } = setup({ anon: 2 });
    const first = await get(app, '/api/recipes');
    expect(first.headers.get('RateLimit-Limit')).toBe('2');
    expect(first.headers.get('RateLimit-Remaining')).toBe('1');
    expect(first.headers.get('RateLimit-Reset')).toBe('60');
    await get(app, '/api/recipes');
    tick(5_000);
    const over = await get(app, '/api/recipes');
    expect(over.status).toBe(429);
    expect(await over.json()).toEqual({ error: 'Too many requests. Try again in a moment.' });
    expect(over.headers.get('Retry-After')).toBe('55');
    expect(over.headers.get('RateLimit-Remaining')).toBe('0');
    expect(over.headers.get('RateLimit-Reset')).toBe('55');
    tick(55_000);
    expect((await get(app, '/api/recipes')).status).toBe(200);
  });

  test('signed-in sessions have their own budget, apart from the address and from each other', async () => {
    const { app } = setup({ user: 3, anon: 1 });
    const a = { cookie: signed('tok-a') };
    for (let i = 0; i < 3; i++) expect((await get(app, '/api/x', a)).status).toBe(200);
    expect((await get(app, '/api/x', a)).status).toBe(429);
    expect((await get(app, '/api/x', { cookie: signed('tok-b') })).status).toBe(200);
    expect((await get(app, '/api/x')).status).toBe(200);
  });

  test("an API token is keyed on its bearer string: tokens share neither the address bucket nor each other's", async () => {
    const { app } = setup({ anon: 1, user: 2 });
    const get = (auth?: string): Promise<Response> =>
      Promise.resolve(app.request('/api/x', { headers: auth ? { authorization: auth } : {} }));
    const a = `Bearer tnr_${'a'.repeat(43)}`;
    const b = `Bearer tnr_${'b'.repeat(43)}`;
    expect([(await get(a)).status, (await get(a)).status, (await get(a)).status]).toEqual([200, 200, 429]);
    expect((await get(b)).status).toBe(200);
    // The address bucket is untouched, and a bearer that is not ours falls back to it.
    expect((await get()).status).toBe(200);
    expect((await get('Bearer something-else')).status).toBe(429);
  });

  test('a cookie with a bad signature or the wrong secret is limited as signed out', async () => {
    const { app } = setup({ user: 50, anon: 1 });
    expect((await get(app, '/api/x', { cookie: signed('t1', 'y'.repeat(32)) })).status).toBe(200);
    // A new made-up cookie per request does not buy a new budget.
    expect((await get(app, '/api/x', { cookie: signed('t2', 'y'.repeat(32)) })).status).toBe(429);
    expect(sessionKey('better-auth.session_token=garbage', SECRET)).toBeNull();
    expect(sessionKey(signed('t3'), SECRET)).toBe(createHash('sha256').update('t3').digest('hex'));
    expect(sessionKey(`__Secure-${signed('t3')}`, SECRET)).not.toBeNull();
  });

  test('X-Forwarded-For is ignored unless the proxy is trusted; then its last entry is the key', async () => {
    const untrusted = setup({ anon: 1 });
    await get(untrusted.app, '/api/x', { 'x-forwarded-for': '1.1.1.1' });
    expect((await get(untrusted.app, '/api/x', { 'x-forwarded-for': '2.2.2.2' })).status).toBe(429);

    const trusted = setup({ anon: 1, trustedProxy: true });
    await get(trusted.app, '/api/x', { 'x-forwarded-for': 'spoof, 1.1.1.1' });
    expect((await get(trusted.app, '/api/x', { 'x-forwarded-for': 'spoof, 1.1.1.1' })).status).toBe(429);
    expect((await get(trusted.app, '/api/x', { 'x-forwarded-for': 'spoof, 2.2.2.2' })).status).toBe(200);

    process.env.TANOOR_CLIENT_IP_HEADER = 'CF-Connecting-IP';
    await get(trusted.app, '/api/x', { 'cf-connecting-ip': '3.3.3.3', 'x-forwarded-for': 'a' });
    expect((await get(trusted.app, '/api/x', { 'cf-connecting-ip': '3.3.3.3', 'x-forwarded-for': 'b' })).status).toBe(
      429,
    );
  });

  test('probes are exempt; other routes, auth included, are not', async () => {
    const { app } = setup({ anon: 1 });
    for (let i = 0; i < 5; i++) {
      expect((await get(app, '/api/health')).status).toBe(200);
      expect((await get(app, '/api/ready')).status).toBe(200);
    }
    expect((await get(app, '/api/health')).headers.get('RateLimit-Limit')).toBeNull();
    expect((await get(app, '/api/auth/get-session')).status).toBe(200);
    expect((await get(app, '/api/auth/get-session')).status).toBe(429);
  });

  test('photo reads count in a separate, larger bucket', async () => {
    const { app } = setup({ anon: 1 });
    expect((await get(app, '/api/x')).status).toBe(200);
    expect((await get(app, '/api/x')).status).toBe(429);
    expect((await get(app, '/api/media/a/thumb')).status).toBe(200);
    const second = await get(app, '/api/media/b/thumb');
    expect(second.status).toBe(200);
    expect(second.headers.get('RateLimit-Limit')).toBe('2');
    expect((await get(app, '/api/media/c/thumb')).status).toBe(429);
  });

  test('0 switches a tier off', async () => {
    const { app } = setup({ anon: 0, user: 1 });
    for (let i = 0; i < 5; i++) expect((await get(app, '/api/x')).status).toBe(200);
    expect((await get(app, '/api/x')).headers.get('RateLimit-Limit')).toBeNull();
  });

  test('a failing key lets the request through', async () => {
    const { app } = setup({ anon: 1 });
    const mw = globalRateLimit({ user: 1, anon: 1, sessionSecret: SECRET });
    const broken = new Hono();
    broken.use('*', async (c, next) => {
      Object.defineProperty(c.req, 'path', { get: () => '/api/x' });
      Object.defineProperty(c.req, 'header', {
        value: () => {
          throw new Error('boom');
        },
      });
      await next();
    });
    broken.use('*', mw);
    broken.get('*', (c) => c.text('ok'));
    expect((await get(broken, '/api/x')).status).toBe(200);
    expect((await get(broken, '/api/x')).status).toBe(200);
    expect(app).toBeDefined();
  });

  test('a per-route limiter still answers its own 429 on top of the global one', async () => {
    const t = 0;
    const app = new Hono();
    app.use('/api/*', globalRateLimit({ user: 100, anon: 100, now: () => t }));
    const own = createLimiter({ limit: 1, windowMs: 1000, now: () => t });
    app.get('/api/search', (c) => (own.allow('k') ? c.json({ ok: true }) : c.json({ error: 'Slow down' }, 429)));
    expect((await get(app, '/api/search')).status).toBe(200);
    const res = await get(app, '/api/search');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Slow down' });
    expect(res.headers.get('RateLimit-Remaining')).toBe('98');
  });

  test('createApp applies it to /api, not to anything else', async () => {
    const app = createApp({ ping: () => Promise.resolve(), rateLimit: { user: 1, anon: 1 } });
    expect((await get(app as unknown as Hono, '/api/nope')).status).toBe(404);
    expect((await get(app as unknown as Hono, '/api/nope')).status).toBe(429);
    expect((await get(app as unknown as Hono, '/api/health')).status).toBe(200);
  });
});

describe.skipIf(!testDatabaseUrl)('with a real Better Auth session cookie', () => {
  test('the signature check accepts what Better Auth sets', async () => {
    const t = await freshDb();
    try {
      const auth = testAuth(t.db);
      const res = await auth.handler(
        new Request('http://localhost:3000/api/auth/sign-up/email', {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
          body: JSON.stringify({ email: 'ada@example.com', password: 'correct horse battery', name: 'ada' }),
        }),
      );
      const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
      expect(sessionKey(cookie, SECRET)).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await t.drop();
    }
  });
});
