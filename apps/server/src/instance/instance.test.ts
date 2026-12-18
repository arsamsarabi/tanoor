import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { testAuth } from '@/testing';

const origin = 'http://localhost:3000';
const json = { 'content-type': 'application/json', origin };

describe.skipIf(!testDatabaseUrl)('with a database', () => {
  let t: FreshDb;
  let app: ReturnType<typeof createApp>;
  let adminCookie = '';
  let userCookie = '';

  const signUp = async (email: string): Promise<string> => {
    const res = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email, password: 'correct horse battery', name: 'X' }),
    });
    return res.headers.get('set-cookie')?.split(';')[0] ?? '';
  };

  beforeAll(async () => {
    t = await freshDb();
    app = createApp({ ping: async () => {}, db: t.db, auth: testAuth(t.db), appUrl: origin });
  });
  afterAll(() => t.drop());

  test('a fresh instance needs setup and is not onboarded', async () => {
    const res = await app.request('/api/instance');
    expect(await res.json()).toMatchObject({
      name: 'Tanoor',
      needsSetup: true,
      onboarded: false,
      registration: 'single_user',
      passwordReset: false,
      features: { subscriptions: false },
    });
  });

  test('the admin onboards with a purpose, which applies its preset', async () => {
    adminCookie = await signUp('ada@example.com');
    const res = await app.request('/api/admin/instance/onboard', {
      method: 'POST',
      headers: { ...json, cookie: adminCookie },
      body: JSON.stringify({ name: 'Our Kitchen', purpose: 'public_community' }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      name: 'Our Kitchen',
      purpose: 'public_community',
      registration: 'open',
      exploreSignedOut: true,
      reportButton: true,
      social: true,
      defaultMeasurement: 'metric',
      features: { subscriptions: false },
    });
    expect(await (await app.request('/api/instance')).json()).toMatchObject({ needsSetup: false, onboarded: true });
  });

  test('onboarding runs once: a second run is a 409 and changes nothing', async () => {
    const res = await app.request('/api/admin/instance/onboard', {
      method: 'POST',
      headers: { ...json, cookie: adminCookie },
      body: JSON.stringify({ name: 'Changed', purpose: 'personal' }),
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'This Tanoor is already set up. Change settings in Instance settings.' });
    const settings = await app.request('/api/admin/instance', { headers: { cookie: adminCookie } });
    expect(await settings.json()).toMatchObject({ name: 'Our Kitchen', purpose: 'public_community' });
  });

  test('every value stays editable after onboarding', async () => {
    const res = await app.request('/api/admin/instance', {
      method: 'PATCH',
      headers: { ...json, cookie: adminCookie },
      body: JSON.stringify({ registration: 'invite_only', reportButton: false, features: { subscriptions: true } }),
    });
    expect(await res.json()).toMatchObject({
      registration: 'invite_only',
      reportButton: false,
      features: { subscriptions: true },
    });
  });

  test('an unknown field or value is refused', async () => {
    const res = await app.request('/api/admin/instance', {
      method: 'PATCH',
      headers: { ...json, cookie: adminCookie },
      body: JSON.stringify({ registration: 'everyone' }),
    });
    expect(res.status).toBe(400);
  });

  test('an unknown feature flag is refused', async () => {
    const res = await app.request('/api/admin/instance', {
      method: 'PATCH',
      headers: { ...json, cookie: adminCookie },
      body: JSON.stringify({ features: { subscriptions: true, foo: 1 } }),
    });
    expect(res.status).toBe(400);
  });

  test('a non-admin cannot read or change instance settings or invites', async () => {
    const res = await app.request('/api/admin/invites', { method: 'POST', headers: { ...json, cookie: adminCookie } });
    const { url } = (await res.json()) as { url: string };
    const token = new URL(url).searchParams.get('invite') ?? '';
    const r = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { ...json, 'x-tanoor-invite': token },
      body: JSON.stringify({ email: 'bob@example.com', password: 'correct horse battery', name: 'Bob' }),
    });
    userCookie = r.headers.get('set-cookie')?.split(';')[0] ?? '';
    for (const [method, path] of [
      ['GET', '/api/admin/instance'],
      ['PATCH', '/api/admin/instance'],
      ['POST', '/api/admin/instance/onboard'],
      ['GET', '/api/admin/invites'],
      ['POST', '/api/admin/invites'],
      ['DELETE', '/api/admin/invites/x'],
    ] as const) {
      expect(
        (
          await app.request(path, {
            method,
            headers: { ...json, cookie: userCookie },
            body: method === 'GET' ? undefined : '{}',
          })
        ).status,
      ).toBe(403);
      expect(
        (await app.request(path, { method, headers: json, body: method === 'GET' ? undefined : '{}' })).status,
      ).toBe(401);
    }
  });

  test('the admin lists and revokes invites; the list never shows tokens', async () => {
    const list = (await (await app.request('/api/admin/invites', { headers: { cookie: adminCookie } })).json()) as {
      id: string;
      usedBy: { name: string } | null;
    }[];
    expect(list.length).toBe(1);
    expect(list[0]?.usedBy).toEqual({ name: 'Bob' });
    expect(JSON.stringify(list)).not.toContain('token');
    const del = await app.request(`/api/admin/invites/${list[0]?.id}`, {
      method: 'DELETE',
      headers: { ...json, cookie: adminCookie },
    });
    expect(del.status).toBe(204);
  });
});
