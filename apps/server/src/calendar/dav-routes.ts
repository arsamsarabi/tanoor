// CalDAV at /dav, outside /api. HTTP Basic: the account's email and an app password, which opens nothing
// else. Wrong sign-ins are counted per address and login, and per address with a higher cap; the right
// password is let in whatever the count, so junk from a shared address locks nobody out. OPTIONS and the
// /.well-known/caldav redirect need no sign-in.
import { repo } from '@tanoor/db';
import { type Context, Hono } from 'hono';
import { clientIp } from '@/http/client-ip';
import { createLimiter } from '@/http/rate-limit';
import { mayConnect } from './account';
import { failureLimit } from './failure-limit';
import { DAV_HEADERS, DAV_ROOT, handleDav } from './protocol';
import { hashAppPassword } from './secrets';
import { davStore, type StoreDeps } from './store';

export const DAV_LIMITS = {
  /** Wrong sign-ins per address and login before that login is blocked there for the window. */
  failures: 10,
  /** Wrong sign-ins per address, for any logins. */
  addressFailures: 100,
  failureWindowMs: 15 * 60_000,
  /** Requests a minute for one account. */
  perUser: 300,
} as const;
/** `lastUsedAt` is written at most this often. */
export const USED_EVERY_MS = 60 * 60_000;
const CHALLENGE = { 'WWW-Authenticate': 'Basic realm="Tanoor", charset="UTF-8"' };

/** The user name and password in an `Authorization: Basic` header, or null. */
export function basicCredentials(header: string | undefined): { login: string; password: string } | null {
  const encoded = header?.match(/^Basic\s+([A-Za-z0-9+/=]+)\s*$/i)?.[1];
  if (!encoded) return null;
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  if (colon < 1) return null;
  return { login: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

export interface DavDeps extends StoreDeps {
  requireEmailVerification: boolean;
  trustedProxy?: boolean;
}

export function davRoutes(deps: DavDeps): Hono {
  const app = new Hono();
  const failures = failureLimit(DAV_LIMITS.failures, DAV_LIMITS.failureWindowMs);
  const addressFailures = failureLimit(DAV_LIMITS.addressFailures, DAV_LIMITS.failureWindowMs);
  const requests = createLimiter({ limit: DAV_LIMITS.perUser, windowMs: 60_000 });

  app.all('/.well-known/caldav', (c) => c.redirect(`${DAV_ROOT}/`, 301));

  const serve = async (c: Context): Promise<Response> => {
    if (c.req.method === 'OPTIONS') return new Response(null, { status: 200, headers: DAV_HEADERS });
    const credentials = basicCredentials(c.req.header('authorization'));
    if (!credentials) {
      return new Response('Sign in with your email and an app password', { status: 401, headers: CHALLENGE });
    }
    const ip = clientIp(c, deps.trustedProxy);
    const login = credentials.login.trim().toLowerCase();
    const pair = `${ip}|${login}`;
    // Looked up by the password's hash, so an unknown login takes as long as a wrong password.
    const found = await repo.findCalendarCredential(deps.db, 'password', await hashAppPassword(credentials.password));
    if (!found || found.user.email.toLowerCase() !== login || !mayConnect(found.user, deps.requireEmailVerification)) {
      if (addressFailures.blocked(ip) || failures.blocked(pair)) {
        return new Response('Too many failed sign-ins. Try again later.', { status: 429 });
      }
      failures.fail(pair);
      addressFailures.fail(ip);
      return new Response('Wrong email or app password', { status: 401, headers: CHALLENGE });
    }
    const { user } = found;
    if (!requests.allow(user.id)) {
      return new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60' } });
    }
    const now = new Date();
    if (!found.lastUsedAt || now.getTime() - found.lastUsedAt.getTime() > USED_EVERY_MS) {
      await repo.markCalendarCredentialUsed(deps.db, found.id, now);
    }
    return handleDav(c.req.raw, davStore(deps, { id: user.id, name: user.name, email: user.email }));
  };
  app.all(DAV_ROOT, serve);
  app.all(`${DAV_ROOT}/*`, serve);
  return app;
}
