import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createMailer } from '@/email';
import { createApp } from '@/http';
import { type FakeSmtp, startFakeSmtp, testAuth } from '@/testing';

const origin = 'http://localhost:3000';
const json = { 'content-type': 'application/json', origin };
const linkIn = (mail: string): string => {
  // Quoted-printable can wrap long lines with '=\n'.
  const flat = mail.replaceAll('=\n', '').replaceAll('=3D', '=');
  const m = flat.match(/https?:\/\/\S+/);
  if (!m) throw new Error('no link in mail');
  return m[0];
};

describe.skipIf(!testDatabaseUrl)('with a database and SMTP', () => {
  let t: FreshDb;
  let smtp: FakeSmtp;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    t = await freshDb();
    smtp = await startFakeSmtp();
    const sendMail = createMailer({ url: `smtp://127.0.0.1:${smtp.port}`, from: 'Tanoor <t@example.com>' });
    const auth = testAuth(t.db, { sendMail, requireEmailVerification: true });
    app = createApp({ ping: async () => {}, db: t.db, auth, appUrl: origin, requireEmailVerification: true });
    // The admin (first account) exists and the instance is open.
    await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'admin@example.com', password: 'correct horse battery', name: 'Admin' }),
    });
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
  });
  afterAll(async () => {
    await smtp.stop();
    await t.drop();
  });

  test('a new account must confirm its email before it can sign in', async () => {
    await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'bob@example.com', password: 'correct horse battery', name: 'Bob' }),
    });
    const signIn = async (): Promise<Response> =>
      app.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ email: 'bob@example.com', password: 'correct horse battery' }),
      });
    expect((await signIn()).status).toBe(403);

    const mail = await smtp.waitFor((m) => m.includes('To: bob@example.com') && m.includes('Confirm your email'));
    const link = new URL(linkIn(mail));
    expect(link.searchParams.get('callbackURL')).toBe('/verify-email');
    await app.request(`${link.pathname}${link.search}`);
    expect((await signIn()).status).toBe(200);
    // 15 s: sign-up and two sign-ins each hash a password (scrypt, CPU-bound), which is slow on a loaded runner.
  }, 15_000);

  test('password reset sends a link, sets the new password and signs out everywhere', async () => {
    const old = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'bob@example.com', password: 'correct horse battery' }),
    });
    const oldCookie = old.headers.get('set-cookie')?.split(';')[0] ?? '';
    const before = smtp.mails.length;
    const ask = await app.request('/api/auth/request-password-reset', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'bob@example.com', redirectTo: '/reset-password' }),
    });
    expect(ask.status).toBe(200);
    const mail = await smtp.waitFor((m) => m.includes('Reset your Tanoor password'), { from: before });
    const token = new URL(linkIn(mail)).pathname.split('/').at(-1) ?? '';

    // A calendar app's password is a sign-in too.
    const credential = await t.pool.query(
      `insert into calendar_credentials (id, user_id, kind, name, secret_hash)
       select gen_random_uuid(), id, 'password', 'phone', 'hash' from users where email = 'bob@example.com'`,
    );
    expect(credential.rowCount).toBe(1);
    const reset = await app.request('/api/auth/reset-password', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ token, newPassword: 'a brand new passphrase' }),
    });
    expect(reset.status).toBe(200);
    const session = await app.request('/api/auth/get-session', { headers: { cookie: oldCookie } });
    expect(await session.json()).toBeNull();
    const signIn = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'bob@example.com', password: 'a brand new passphrase' }),
    });
    expect(signIn.status).toBe(200);
    expect((await t.pool.query('select 1 from calendar_credentials')).rows).toHaveLength(0);
  });

  test('asking for a reset for an unknown address answers the same way and sends nothing', async () => {
    const before = smtp.mails.length;
    const res = await app.request('/api/auth/request-password-reset', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'nobody@example.com', redirectTo: '/reset-password' }),
    });
    expect(res.status).toBe(200);
    await Bun.sleep(300);
    expect(smtp.mails.length).toBe(before);
  });
});
