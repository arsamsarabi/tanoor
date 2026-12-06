import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { Hono } from 'hono';
import { testAuth } from '@/testing';
import { CONFIRM_EMAIL_FIRST, optionalUser, requireUser } from './require-user';

const origin = 'http://localhost:3000';
const password = 'correct horse battery';

describe.skipIf(!testDatabaseUrl)('requireUser with requireVerified', () => {
  let t: FreshDb;
  let app: Hono;

  const signUp = async (email: string): Promise<string> => {
    const res = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password, name: email.split('@')[0] }),
    });
    return res.headers.get('set-cookie')?.split(';')[0] ?? '';
  };
  const get = async (cookie: string): Promise<Response> => app.request('/guarded', { headers: { cookie } });
  const viewer = async (cookie: string): Promise<unknown> =>
    (await app.request('/viewer', { headers: { cookie } })).json();
  let adaCookie = '';

  beforeAll(async () => {
    t = await freshDb();
    const auth = testAuth(t.db);
    app = new Hono();
    app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
    app.get('/guarded', requireUser(auth, { requireVerified: true }), (c) => c.json({ ok: true }));
    app.get('/viewer', optionalUser(auth, { requireVerified: true }), (c) => c.json({ viewer: c.var.viewerId }));
    // The first account is a confirmed admin; the instance opens for the next ones.
    adaCookie = await signUp('ada@example.com');
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
  });
  afterAll(() => t.drop());

  test('a signed-in unconfirmed user gets 403 CONFIRM_EMAIL_FIRST', async () => {
    const res = await get(await signUp('bob@example.com'));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: CONFIRM_EMAIL_FIRST });
  });

  test('a confirmed user passes', async () => {
    const res = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email: 'ada@example.com', password }),
    });
    expect((await get(res.headers.get('set-cookie')?.split(';')[0] ?? '')).status).toBe(200);
  });

  test('optionalUser sets the confirmed viewer, and null when signed out or unconfirmed', async () => {
    expect(await viewer(adaCookie)).toEqual({ viewer: expect.any(String) });
    expect(await viewer('')).toEqual({ viewer: null });
    expect(await viewer(await signUp('cy@example.com'))).toEqual({ viewer: null });
  });
});
