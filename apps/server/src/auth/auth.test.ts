import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo, schema } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { createInviteLink, hashInviteToken, INVITE_HEADER } from '@/instance/invites';
import { createSetupGate } from '@/instance/setup-code';
import { testAuth } from '@/testing';
import {
  INVITE_INVALID,
  INVITE_REQUIRED,
  NAME_TOO_LONG,
  SETUP_LOCKED,
  SIGN_UPS_CLOSED,
  WRONG_SETUP_CODE,
} from './auth';

const origin = 'http://localhost:3000';
const password = 'correct horse battery';

describe.skipIf(!testDatabaseUrl)('with a database', () => {
  let t: FreshDb;
  let app: ReturnType<typeof createApp>;

  const signUp = async (email: string, headers: Record<string, string> = {}): Promise<Response> =>
    app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, ...headers },
      body: JSON.stringify({ email, password, name: email.split('@')[0] }),
    });

  beforeAll(async () => {
    t = await freshDb();
    const gate = createSetupGate({ fixed: '1234', announce: () => {} });
    app = createApp({ ping: async () => {}, db: t.db, auth: testAuth(t.db, { setupGate: gate }), appUrl: origin });
  });
  afterAll(() => t.drop());

  test('the first sign-up needs the setup code, and becomes a confirmed admin', async () => {
    const wrong = await signUp('ada@example.com', { 'x-tanoor-setup-code': '0000' });
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({ message: WRONG_SETUP_CODE, code: 'WRONG_SETUP_CODE' });

    expect((await signUp('ada@example.com', { 'x-tanoor-setup-code': '1234' })).status).toBe(200);
    const [ada] = await t.db.select().from(schema.users);
    expect(ada).toMatchObject({ email: 'ada@example.com', role: 'admin', emailVerified: true });
  });

  test('with Turnstile on, sign-up needs a token and sign-in does not', async () => {
    const guarded = createApp({
      ping: async () => {},
      db: t.db,
      auth: testAuth(t.db, { turnstileSecretKey: 'test-secret' }),
      appUrl: origin,
    });
    const post = async (path: string): Promise<Response> =>
      guarded.request(`/api/auth/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ email: 'ada@example.com', password, name: 'ada' }),
      });
    const refused = await post('sign-up/email');
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ code: 'MISSING_RESPONSE' });
    expect((await post('sign-in/email')).status).toBe(200);
  });

  test('a name over 100 characters is refused', async () => {
    const res = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'x-tanoor-setup-code': '1234' },
      body: JSON.stringify({ email: 'long@example.com', password, name: 'n'.repeat(101) }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toBe(NAME_TOO_LONG);
  });

  test('single-user turns later sign-ups away', async () => {
    const res = await signUp('bob@example.com');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toBe(SIGN_UPS_CLOSED);
  });

  test('invite-only needs a valid invite, and each invite works once', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
    const noInvite = await signUp('bob@example.com');
    expect(((await noInvite.json()) as { message: string }).message).toBe(INVITE_REQUIRED);

    const [admin] = await t.db.select().from(schema.users);
    const { url } = await createInviteLink(t.db, admin?.id ?? '', origin);
    const token = new URL(url).searchParams.get('invite') ?? '';
    expect((await signUp('bob@example.com', { [INVITE_HEADER]: token })).status).toBe(200);
    const reused = await signUp('cy@example.com', { [INVITE_HEADER]: token });
    expect(reused.status).toBe(400);
    expect(((await reused.json()) as { message: string }).message).toBe(INVITE_INVALID);

    const [invite] = await repo.listInvites(t.db);
    const bob = (await t.db.select().from(schema.users)).find((u) => u.email === 'bob@example.com');
    expect(invite?.usedBy).toBe(bob?.id);
    expect(bob?.role).toBe('user');
  });

  test('open lets anyone sign up as a user', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    expect((await signUp('dee@example.com')).status).toBe(200);
  });

  test('an invite header does not mark the invite used by someone in open mode, or once used', async () => {
    const [admin] = await t.db.select().from(schema.users);
    const { url } = await createInviteLink(t.db, admin?.id ?? '', origin);
    const token = new URL(url).searchParams.get('invite') ?? '';
    expect((await signUp('eve@example.com', { [INVITE_HEADER]: token })).status).toBe(200);
    const unused = (await repo.listInvites(t.db)).find((i) => i.usedAt === null);
    expect(unused?.usedBy).toBeNull();

    // A used invite's owner is never overwritten.
    const [used] = (await repo.listInvites(t.db)).filter((i) => i.usedBy !== null);
    const eve = (await t.db.select().from(schema.users)).find((u) => u.email === 'eve@example.com');
    await repo.recordInviteUser(t.db, await hashInviteToken(token), eve?.id ?? '');
    expect((await repo.listInvites(t.db)).find((i) => i.id === used?.id)?.usedBy).toBe(used?.usedBy);
  });

  test('a name over 100 characters is refused on update too', async () => {
    const login = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email: 'dee@example.com', password }),
    });
    const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? '';
    const res = await app.request('/api/auth/update-user', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie },
      body: JSON.stringify({ name: 'n'.repeat(101) }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toBe(NAME_TOO_LONG);
  });

  test('sign-in returns a session cookie that get-session accepts', async () => {
    const res = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email: 'ada@example.com', password }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
    const session = await app.request('/api/auth/get-session', { headers: { cookie } });
    expect(((await session.json()) as { user: { email: string } }).user.email).toBe('ada@example.com');
  });
});

describe.skipIf(!testDatabaseUrl)('the setup gate locks', () => {
  test('after too many wrong codes the message says to restart', async () => {
    const t = await freshDb();
    const gate = createSetupGate({ announce: () => {} });
    const app = createApp({
      ping: async () => {},
      db: t.db,
      auth: testAuth(t.db, { setupGate: gate }),
      appUrl: origin,
    });
    let last = { message: '', code: '' };
    for (let i = 0; i < 26; i++) {
      const res = await app.request('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, 'x-tanoor-setup-code': 'nope' },
        body: JSON.stringify({ email: `x${i}@example.com`, password, name: 'x' }),
      });
      last = (await res.json()) as { message: string; code: string };
    }
    expect(last).toMatchObject({ message: SETUP_LOCKED, code: 'SETUP_LOCKED' });
    await t.drop();
    // 26 sign-ups, each hashing a password, outlast the default 5 s timeout on slow machines.
  }, 30_000);
});
