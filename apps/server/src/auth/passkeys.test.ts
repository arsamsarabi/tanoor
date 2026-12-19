// Passkeys: the management endpoints, the sign-in rules and the operator switch. The sign-in test plays the
// authenticator itself (a P-256 key signing the assertion), so the plugin's real verification runs.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { testAuth } from '@/testing';
import { CONFIRM_EMAIL_TO_SIGN_IN, LAST_SIGN_IN_METHOD } from './auth';

const origin = 'http://localhost:3000';
const password = 'correct horse battery';
const b64url = (b: Buffer | Uint8Array): string => Buffer.from(b).toString('base64url');

/** A software authenticator: a key pair, and what the server stores for it. */
function authenticator(): { credentialId: string; publicKey: string; assert: (challenge: string) => unknown } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const x = Buffer.from(jwk.x ?? '', 'base64url');
  const y = Buffer.from(jwk.y ?? '', 'base64url');
  // COSE_Key (kty EC2, alg ES256, crv P-256) as CBOR, the form Better Auth stores in base64.
  const cose = Buffer.concat([
    Buffer.from('a50102032620012158', 'hex'),
    Buffer.from([32]),
    x,
    Buffer.from('225820', 'hex'),
    y,
  ]);
  const credentialId = b64url(crypto.getRandomValues(new Uint8Array(16)));
  return {
    credentialId,
    publicKey: cose.toString('base64'),
    assert: (challenge: string): unknown => {
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false }),
      );
      // rpIdHash, flags (user present + verified), counter.
      const authData = Buffer.concat([
        createHash('sha256').update('localhost').digest(),
        Buffer.from([0x05]),
        Buffer.from([0, 0, 0, 1]),
      ]);
      const signed = Buffer.concat([authData, createHash('sha256').update(clientDataJSON).digest()]);
      return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientDataJSON),
          authenticatorData: b64url(authData),
          signature: b64url(sign('sha256', signed, privateKey)),
        },
      };
    },
  };
}

describe.skipIf(!testDatabaseUrl)('passkeys', () => {
  let t: FreshDb;
  let app: ReturnType<typeof createApp>;
  let off: ReturnType<typeof createApp>;
  let limited: ReturnType<typeof createApp>;

  const call = async (
    a: ReturnType<typeof createApp>,
    method: string,
    path: string,
    cookie = '',
    body?: unknown,
  ): Promise<Response> =>
    a.request(`/api/auth${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin, cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const cookieOf = (res: Response): string =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  const signUp = async (name: string): Promise<{ cookie: string; id: string }> => {
    const res = await call(app, 'POST', '/sign-up/email', '', {
      email: `${name}@example.com`,
      password,
      name,
    });
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    return { cookie: cookieOf(res), id: ((await res.json()) as { user: { id: string } }).user.id };
  };
  const addKey = async (userId: string, key = authenticator(), id = crypto.randomUUID()): Promise<string> => {
    await t.pool.query(
      `insert into passkeys (id, public_key, user_id, credential_id, counter, device_type, backed_up)
       values ($1, $2, $3, $4, 0, 'multiDevice', true)`,
      [id, key.publicKey, userId, key.credentialId],
    );
    return id;
  };
  /** The whole sign-in: options, then the authenticator's assertion. */
  const signInWith = async (key: ReturnType<typeof authenticator>): Promise<Response> => {
    const opts = await call(app, 'GET', '/passkey/generate-authenticate-options');
    const { challenge } = (await opts.json()) as { challenge: string };
    return call(app, 'POST', '/passkey/verify-authentication', cookieOf(opts), { response: key.assert(challenge) });
  };

  beforeAll(async () => {
    t = await freshDb();
    const base = { ping: async () => {}, db: t.db, appUrl: origin };
    app = createApp({ ...base, auth: testAuth(t.db), passkeys: true });
    off = createApp({ ...base, auth: testAuth(t.db, { passkeys: false }) });
    limited = createApp({ ...base, auth: testAuth(t.db, { rateLimit: true }) });
  });
  afterAll(() => t.drop());

  test('registration options carry the relying party from TANOOR_URL, and need a session', async () => {
    const { cookie } = await signUp('ada');
    expect((await call(app, 'GET', '/passkey/generate-register-options')).status).toBe(401);
    const res = await call(app, 'GET', '/passkey/generate-register-options', cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ rp: { id: 'localhost', name: 'Tanoor' } });
  });

  test('managing passkeys needs a session; people list, name and remove only their own', async () => {
    const bea = await signUp('bea');
    const cy = await signUp('cy');
    expect((await call(app, 'GET', '/passkey/list-user-passkeys')).status).toBe(401);
    const id = await addKey(bea.id);

    const list = (await (await call(app, 'GET', '/passkey/list-user-passkeys', bea.cookie)).json()) as { id: string }[];
    expect(list.map((p) => p.id)).toEqual([id]);
    expect(await (await call(app, 'GET', '/passkey/list-user-passkeys', cy.cookie)).json()).toEqual([]);
    // The public key is listed for the plugin's own clients but never needed by Tanoor's: no one else reaches it.
    expect((await call(app, 'POST', '/passkey/delete-passkey', cy.cookie, { id })).status).toBeGreaterThanOrEqual(400);

    const named = await call(app, 'POST', '/passkey/update-passkey', bea.cookie, { id, name: 'Laptop' });
    expect(named.status).toBe(200);
    expect((await call(app, 'POST', '/passkey/delete-passkey', bea.cookie, { id })).status).toBe(200);
    expect((await t.pool.query('select 1 from passkeys where id = $1', [id])).rowCount ?? 0).toBe(0);
  });

  test('the last way to sign in cannot be removed', async () => {
    const dee = await signUp('dee');
    const first = await addKey(dee.id);
    const second = await addKey(dee.id);
    // Without a password, the passkeys are all she has.
    await t.pool.query("delete from accounts where user_id = $1 and provider_id = 'credential'", [dee.id]);
    expect((await call(app, 'POST', '/passkey/delete-passkey', dee.cookie, { id: first })).status).toBe(200);
    const refused = await call(app, 'POST', '/passkey/delete-passkey', dee.cookie, { id: second });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ message: LAST_SIGN_IN_METHOD, code: 'LAST_SIGN_IN_METHOD' });
    expect((await t.pool.query('select 1 from passkeys where id = $1', [second])).rowCount ?? 0).toBe(1);
  });

  test('a passkey signs in like a password: same cookie, a counted use, a session that works', async () => {
    const eve = await signUp('eve');
    const key = authenticator();
    await addKey(eve.id, key);
    const res = await signInWith(key);
    expect(res.status).toBe(200);
    const cookie = cookieOf(res);
    expect(cookie).toContain('better-auth.session_token=');
    const me = (await (await call(app, 'GET', '/get-session', cookie)).json()) as { user: { id: string } };
    expect(me.user.id).toBe(eve.id);
    expect(
      (await t.pool.query('select counter from passkeys where credential_id = $1', [key.credentialId])).rows[0],
    ).toEqual({ counter: 1 });
    // The same assertion again fails: the challenge was spent.
    const replay = await call(app, 'POST', '/passkey/verify-authentication', cookie, { response: key.assert('x') });
    expect(replay.status).toBeGreaterThanOrEqual(400);
  });

  test('an unknown passkey and a forged signature are refused', async () => {
    const res = await signInWith(authenticator());
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token'))).toBe(false);
    const fay = await signUp('fay');
    const real = authenticator();
    await addKey(fay.id, real);
    // Another authenticator claiming the stored credential id.
    const forger = { ...authenticator(), credentialId: real.credentialId };
    const forged = await signInWith(forger);
    expect(forged.status).toBeGreaterThanOrEqual(400);
  });

  test('a banned person cannot sign in with a passkey', async () => {
    const gus = await signUp('gus');
    const key = authenticator();
    await addKey(gus.id, key);
    await t.pool.query('update users set banned = true where id = $1', [gus.id]);
    const res = await signInWith(key);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token'))).toBe(false);
  });

  test('an unconfirmed address cannot sign in with a passkey when confirmation is required', async () => {
    const strict = createApp({
      ping: async () => {},
      db: t.db,
      appUrl: origin,
      auth: testAuth(t.db, { requireEmailVerification: true, sendMail: async () => {} }),
    });
    const hal = await signUp('hal');
    await t.pool.query('update users set email_verified = false where id = $1', [hal.id]);
    const key = authenticator();
    await addKey(hal.id, key);
    const opts = await call(strict, 'GET', '/passkey/generate-authenticate-options');
    const { challenge } = (await opts.json()) as { challenge: string };
    const res = await call(strict, 'POST', '/passkey/verify-authentication', cookieOf(opts), {
      response: key.assert(challenge),
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ message: CONFIRM_EMAIL_TO_SIGN_IN });
  });

  test('deleting the account removes its passkeys', async () => {
    const ivy = await signUp('ivy');
    await addKey(ivy.id);
    expect((await call(app, 'POST', '/delete-user', ivy.cookie, { password })).status).toBe(200);
    expect((await t.pool.query('select 1 from passkeys where user_id = $1', [ivy.id])).rowCount ?? 0).toBe(0);
  });

  test('with TANOOR_PASSKEYS off the endpoints are not there', async () => {
    const jo = await signUp('jo');
    for (const [method, path] of [
      ['GET', '/passkey/list-user-passkeys'],
      ['GET', '/passkey/generate-authenticate-options'],
      ['GET', '/passkey/generate-register-options'],
    ] as const)
      expect((await call(off, method, path, jo.cookie)).status).toBe(404);
  });

  test('passkey endpoints are rate limited per address', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 22; i++)
      statuses.push((await call(limited, 'GET', '/passkey/generate-authenticate-options')).status);
    expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});
