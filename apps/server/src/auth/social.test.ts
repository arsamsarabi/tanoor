// Sign in with Google and GitHub. The provider's own calls are stood in for (its profile, its token check);
// everything Tanoor decides runs for real: registration rules, linking rules, bans and the last-method guard.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { createInviteLink, INVITE_HEADER } from '@/instance/invites';
import { testAuth } from '@/testing';
import { LAST_SIGN_IN_METHOD } from './auth';
import { OAUTH_EMAIL_UNVERIFIED, OAUTH_FIRST_ACCOUNT } from './social';

const origin = 'http://localhost:3000';
const password = 'correct horse battery';

interface Profile {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

describe.skipIf(!testDatabaseUrl)('social sign-in', () => {
  let t: FreshDb;
  let app: ReturnType<typeof createApp>;
  /** What "Google" says about the person signing in; each test sets it. */
  let profile: Profile = { sub: 'g-0', email: 'nobody@example.com', name: 'Nobody', emailVerified: true };

  const call = async (
    method: string,
    path: string,
    cookie = '',
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Response> =>
    app.request(`/api/auth${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin, cookie, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const cookieOf = (res: Response): string =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  const withGoogle = (p: Partial<Profile>, headers: Record<string, string> = {}): Promise<Response> => {
    profile = { sub: `g-${crypto.randomUUID()}`, email: 'x@example.com', name: 'X', emailVerified: true, ...p };
    return call('POST', '/sign-in/social', '', { provider: 'google', idToken: { token: 'provider-token' } }, headers);
  };
  const count = async (sql: string, args: unknown[] = []): Promise<number> =>
    (await t.pool.query(sql, args)).rowCount ?? 0;
  const signUpWithPassword = async (email: string): Promise<{ cookie: string; id: string }> => {
    const res = await call('POST', '/sign-up/email', '', { email, password, name: email.split('@')[0] });
    return { cookie: cookieOf(res), id: ((await res.json()) as { user: { id: string } }).user.id };
  };

  beforeAll(async () => {
    t = await freshDb();
    app = createApp({
      ping: async () => {},
      db: t.db,
      appUrl: origin,
      socialProviders: ['google'],
      auth: testAuth(t.db, {
        socialProviders: { google: { clientId: 'gid', clientSecret: 'gsecret' } },
        socialProviderOverrides: {
          google: {
            disableIdTokenSignIn: false,
            verifyIdToken: async (): Promise<boolean> => true,
            getUserInfo: async (): Promise<unknown> => ({
              user: { name: profile.name, email: profile.email, emailVerified: profile.emailVerified },
              data: { sub: profile.sub },
            }),
          },
        },
      }),
    });
  });
  afterAll(() => t.drop());

  test('the first account is made on the setup form, not through a provider', async () => {
    const res = await withGoogle({ email: 'first@example.com' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ message: OAUTH_FIRST_ACCOUNT, code: 'OAUTH_FIRST_ACCOUNT' });
    expect(await count('select 1 from users')).toBe(0);
  });

  test('the public instance lists the enabled providers and no secrets', async () => {
    await signUpWithPassword('root@example.com');
    const res = await app.request('/api/instance');
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ socialProviders: ['google'] });
    expect(text).not.toContain('gsecret');
    expect(text).not.toContain('gid');
  });

  test('registration is closed or invite-only unless an invite comes along', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'single_user' });
    const closed = await withGoogle({ email: 'closed@example.com' });
    expect(await closed.json()).toMatchObject({ code: 'SIGN_UPS_CLOSED' });

    await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
    const refused = await withGoogle({ email: 'inv@example.com' });
    expect(await refused.json()).toMatchObject({ code: 'INVITE_REQUIRED' });
    expect(await count("select 1 from users where email = 'inv@example.com'")).toBe(0);

    const [root] = (await t.pool.query("select id from users where role = 'admin'")).rows as { id: string }[];
    const { url } = await createInviteLink(t.db, root?.id ?? '', origin);
    const token = new URL(url).searchParams.get('invite') ?? '';
    const ok = await withGoogle({ email: 'inv@example.com' }, { [INVITE_HEADER]: token });
    expect(ok.status).toBe(200);
    expect(await count("select 1 from users where email = 'inv@example.com'")).toBe(1);
    // The invite is spent.
    const again = await withGoogle({ email: 'inv2@example.com' }, { [INVITE_HEADER]: token });
    expect(await again.json()).toMatchObject({ code: 'INVITE_INVALID' });
  });

  test('a new account is an ordinary Tanoor account, with no provider tokens kept', async () => {
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    const res = await withGoogle({ email: 'ada@example.com', name: 'Ada' });
    expect(res.status).toBe(200);
    const cookie = cookieOf(res);
    expect(cookie).toContain('better-auth.session_token=');
    const user = (await t.pool.query("select role, email_verified, name from users where email = 'ada@example.com'"))
      .rows[0];
    expect(user).toEqual({ role: 'user', email_verified: true, name: 'Ada' });
    const account = (
      await t.pool.query(
        "select provider_id, access_token, refresh_token, id_token, password from accounts a join users u on u.id = a.user_id where u.email = 'ada@example.com'",
      )
    ).rows[0];
    expect(account).toEqual({
      provider_id: 'google',
      access_token: null,
      refresh_token: null,
      id_token: null,
      password: null,
    });
    const me = (await (await call('GET', '/get-session', cookie)).json()) as { user: { email: string } };
    expect(me.user.email).toBe('ada@example.com');
  });

  test('an address the provider has not confirmed makes no account', async () => {
    const res = await withGoogle({ email: 'maybe@example.com', emailVerified: false });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ message: OAUTH_EMAIL_UNVERIFIED, code: 'OAUTH_EMAIL_UNVERIFIED' });
    expect(await count("select 1 from users where email = 'maybe@example.com'")).toBe(0);
  });

  test('an existing account is linked only when both the provider and the account have confirmed the address', async () => {
    const bea = await signUpWithPassword('bea@example.com');
    await t.pool.query("update users set email_verified = true where email = 'bea@example.com'");

    // The provider has not confirmed it: no link, no session.
    const unconfirmed = await withGoogle({ email: 'bea@example.com', emailVerified: false });
    expect(unconfirmed.status).toBeGreaterThanOrEqual(400);
    expect(cookieOf(unconfirmed)).not.toContain('session_token');
    expect(await count("select 1 from accounts where user_id = $1 and provider_id = 'google'", [bea.id])).toBe(0);

    // Both confirmed: the provider joins Bea's own account.
    const linked = await withGoogle({ email: 'bea@example.com' });
    expect(linked.status).toBe(200);
    expect(await count("select 1 from accounts where user_id = $1 and provider_id = 'google'", [bea.id])).toBe(1);
    expect(await count("select 1 from users where email = 'bea@example.com'")).toBe(1);
    const me = (await (await call('GET', '/get-session', cookieOf(linked))).json()) as { user: { id: string } };
    expect(me.user.id).toBe(bea.id);

    // Cy's own address is not confirmed, so a provider can't claim the account.
    const cy = await signUpWithPassword('cy@example.com');
    const claimed = await withGoogle({ email: 'cy@example.com' });
    expect(claimed.status).toBeGreaterThanOrEqual(400);
    expect(await count("select 1 from accounts where user_id = $1 and provider_id = 'google'", [cy.id])).toBe(0);
  });

  test('a banned person cannot sign in through a provider', async () => {
    const res = await withGoogle({ email: 'dee@example.com' });
    expect(res.status).toBe(200);
    await t.pool.query("update users set banned = true where email = 'dee@example.com'");
    const again = await withGoogle({ ...profile, email: 'dee@example.com' });
    expect(again.status).toBeGreaterThanOrEqual(400);
    expect(cookieOf(again)).not.toContain('session_token=');
  });

  test('the last way to sign in cannot be unlinked; with another one it can', async () => {
    const res = await withGoogle({ email: 'eve@example.com' });
    const cookie = cookieOf(res);
    const accounts = (await (await call('GET', '/list-accounts', cookie)).json()) as {
      id: string;
      providerId: string;
    }[];
    expect(accounts.map((a) => a.providerId)).toEqual(['google']);
    const only = accounts[0]?.id ?? '';
    const refused = await call('POST', '/unlink-account', cookie, { accountId: only });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ message: LAST_SIGN_IN_METHOD, code: 'LAST_SIGN_IN_METHOD' });
    expect(await count('select 1 from accounts where id = $1', [only])).toBe(1);

    // A passkey is another way in.
    await t.pool.query(
      `insert into passkeys (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       select 'pk-eve', 'k', id, 'cred-eve', 0, 'singleDevice', false from users where email = 'eve@example.com'`,
    );
    expect((await call('POST', '/unlink-account', cookie, { accountId: only })).status).toBe(200);
    expect(await count('select 1 from accounts where id = $1', [only])).toBe(0);
  });

  test('someone with a password can unlink a provider, and linking needs a session', async () => {
    const fay = await signUpWithPassword('fay@example.com');
    await t.pool.query("update users set email_verified = true where email = 'fay@example.com'");
    expect((await withGoogle({ email: 'fay@example.com' })).status).toBe(200);
    const list = (await (await call('GET', '/list-accounts', fay.cookie)).json()) as {
      id: string;
      providerId: string;
    }[];
    const google = list.find((a) => a.providerId === 'google');
    expect((await call('POST', '/unlink-account', fay.cookie, { accountId: google?.id })).status).toBe(200);
    expect(await count("select 1 from accounts where user_id = $1 and provider_id = 'credential'", [fay.id])).toBe(1);
    expect((await call('POST', '/link-social', '', { provider: 'google', callbackURL: '/' })).status).toBe(401);
  });

  describe("the redirect round trip, with the provider's token call faked", () => {
    const realFetch = globalThis.fetch;
    afterEach(() => {
      globalThis.fetch = realFetch;
    });
    const fakeToken = (): void => {
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> =>
        String(input instanceof Request ? input.url : input).startsWith('https://oauth2.googleapis.com/')
          ? Response.json({ access_token: 'at', token_type: 'Bearer', expires_in: 3600, scope: 'email profile openid' })
          : realFetch(input, init)) as typeof fetch;
    };
    /** Starts sign-in, then plays the provider's redirect back; returns where Tanoor sends the browser. */
    const roundTrip = async (extra: Record<string, unknown> = {}, cookie = ''): Promise<Response> => {
      fakeToken();
      const start = await call('POST', '/sign-in/social', cookie, {
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: '/sign-in',
        ...extra,
      });
      const { url } = (await start.json()) as { url: string };
      return app.request(`/api/auth/callback/google?code=abc&state=${new URL(url).searchParams.get('state')}`, {
        headers: { cookie: [cookie, cookieOf(start)].filter(Boolean).join('; ') },
      });
    };

    test('signing up through the provider sets the normal session cookie and goes home', async () => {
      await repo.updateInstanceSettings(t.db, { registration: 'open' });
      profile = { sub: 'g-rt-1', email: 'gil@example.com', name: 'Gil', emailVerified: true };
      const res = await roundTrip();
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('/');
      expect(cookieOf(res)).toContain('better-auth.session_token=');
      expect(await count("select 1 from users where email = 'gil@example.com'")).toBe(1);
    });

    test('an invite-only instance needs the invite carried through the redirect, and says why when it is missing', async () => {
      await repo.updateInstanceSettings(t.db, { registration: 'invite_only' });
      profile = { sub: 'g-rt-2', email: 'hal@example.com', name: 'Hal', emailVerified: true };
      const refused = await roundTrip();
      expect(refused.status).toBe(302);
      expect(new URL(refused.headers.get('location') ?? '', origin).searchParams.get('error')).toBe('INVITE_REQUIRED');
      expect(await count("select 1 from users where email = 'hal@example.com'")).toBe(0);

      const [root] = (await t.pool.query("select id from users where role = 'admin'")).rows as { id: string }[];
      const { url } = await createInviteLink(t.db, root?.id ?? '', origin);
      const token = new URL(url).searchParams.get('invite') ?? '';
      const ok = await roundTrip({ additionalData: { invite: token } });
      expect(ok.headers.get('location')).toBe('/');
      expect(await count("select 1 from users where email = 'hal@example.com'")).toBe(1);
      await repo.updateInstanceSettings(t.db, { registration: 'open' });
    });

    test('an unconfirmed provider address comes back to the sign-in page with a code, not a page of JSON', async () => {
      profile = { sub: 'g-rt-3', email: 'ivy@example.com', name: 'Ivy', emailVerified: false };
      const res = await roundTrip();
      expect(res.status).toBe(302);
      expect(new URL(res.headers.get('location') ?? '', origin).searchParams.get('error')).toBe(
        'OAUTH_EMAIL_UNVERIFIED',
      );
    });

    test('a signed-in cook can link a provider; it joins their account even with another address', async () => {
      const jo = await signUpWithPassword('jo@example.com');
      profile = { sub: 'g-rt-4', email: 'jo.other@example.com', name: 'Jo', emailVerified: true };
      fakeToken();
      const start = await call('POST', '/link-social', jo.cookie, { provider: 'google', callbackURL: '/' });
      const { url } = (await start.json()) as { url: string };
      const res = await app.request(
        `/api/auth/callback/google?code=abc&state=${new URL(url).searchParams.get('state')}`,
        {
          headers: { cookie: [jo.cookie, cookieOf(start)].join('; ') },
        },
      );
      expect(res.headers.get('location')).toBe('/');
      expect(await count("select 1 from accounts where user_id = $1 and provider_id = 'google'", [jo.id])).toBe(1);
      expect(await count("select 1 from users where email = 'jo.other@example.com'")).toBe(0);
    });
  });

  test('the redirect asks only for the email scope and returns to TANOOR_URL', async () => {
    const res = await call('POST', '/sign-in/social', '', { provider: 'google', callbackURL: '/' });
    const { url } = (await res.json()) as { url: string };
    const target = new URL(url);
    expect(target.host).toBe('accounts.google.com');
    expect(target.searchParams.get('scope')).toBe('email profile openid');
    expect(target.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/callback/google`);
    // GitHub is not set up here.
    expect((await call('POST', '/sign-in/social', '', { provider: 'github', callbackURL: '/' })).status).toBe(404);
  });

  test('GitHub asks for user:email only', async () => {
    const both = createApp({
      ping: async () => {},
      db: t.db,
      appUrl: origin,
      auth: testAuth(t.db, { socialProviders: { github: { clientId: 'hid', clientSecret: 'hsecret' } } }),
    });
    const res = await both.request('/api/auth/sign-in/social', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ provider: 'github', callbackURL: '/' }),
    });
    const target = new URL(((await res.json()) as { url: string }).url);
    expect(target.host).toBe('github.com');
    expect(target.searchParams.get('scope')).toBe('user:email');
    expect(target.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/callback/github`);
  });

  test('with no providers set up, none is offered and sign-in with one is refused', async () => {
    const plain = createApp({ ping: async () => {}, db: t.db, appUrl: origin, auth: testAuth(t.db) });
    expect(
      ((await (await plain.request('/api/instance')).json()) as { socialProviders: string[] }).socialProviders,
    ).toEqual([]);
    const res = await plain.request('/api/auth/sign-in/social', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
    });
    expect(res.status).toBe(404);
  });
});
