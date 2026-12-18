// A baseline request limit on everything under /api, in front of the per-route limits.
//
// Key choice. Looking the user up would cost a database call on every request, so signed-in traffic is
// keyed on the session cookie instead: its token, after checking the cookie's HMAC signature with
// BETTER_AUTH_SECRET (no I/O). The signature check matters: without it a client could send a fresh made-up
// cookie per request and get a new budget each time. A cookie that fails the check, or no cookie, falls
// back to the client address (clientIp: forwarding headers count only behind TANOOR_TRUSTED_PROXY).
// An API token (`Authorization: Bearer tnr_...`) is keyed on a hash of the bearer string, again without a
// database call, so tokens do not share their holder's address bucket. A made-up bearer string gets a fresh
// bucket here, but the token middleware refuses it after a few wrong guesses per address, and it costs one
// indexed lookup.
// Tradeoff: the budget is per session, not per user, and a revoked session still counts as itself until
// it expires; a signed-out request with a revoked cookie is limited as signed in (it gets 401s anyway).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { log } from '@tanoor/core/log';
import type { MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';
import { parse } from 'hono/utils/cookie';
import { bearerSecret } from '@/tokens/secrets';
import { clientIp } from './client-ip';
import { createLimiter, type Limiter } from './rate-limit';

export const WINDOW_MS = 60_000;
export const DEFAULT_USER_LIMIT = 600;
export const DEFAULT_ANON_LIMIT = 120;
/** Photo reads get their own bucket this many times the size of the main one. */
export const MEDIA_FACTOR = 2;
const EXEMPT = new Set(['/api/health', '/api/ready']);
const TOO_MANY = 'Too many requests. Try again in a moment.';
const COOKIE = 'better-auth.session_token';

export interface GlobalLimitOptions {
  /** Requests per minute for a signed-in session; 0 = unlimited. */
  readonly user: number;
  /** Requests per minute for a signed-out address; 0 = unlimited. */
  readonly anon: number;
  /** BETTER_AUTH_SECRET, to verify the session cookie's signature. Without it everyone is keyed by address. */
  readonly sessionSecret?: string | undefined;
  readonly now?: () => number;
}

/** The session token hash when the request carries a validly signed Better Auth session cookie. */
export function sessionKey(cookieHeader: string | undefined, secret: string | undefined): string | null {
  if (!cookieHeader || !secret) return null;
  const jar = parse(cookieHeader);
  const raw = jar[COOKIE] ?? jar[`__Secure-${COOKIE}`];
  if (!raw) return null;
  const value = decodeURIComponent(raw);
  const dot = value.lastIndexOf('.');
  if (dot < 1) return null;
  const token = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(createHmac('sha256', secret).update(token).digest('base64'));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return createHash('sha256').update(token).digest('hex');
}

/** The hash of the bearer string when the request carries one that looks like a Tanoor token. */
export const bearerKey = (header: string | undefined): string | null => {
  const secret = bearerSecret(header);
  return secret ? createHash('sha256').update(secret).digest('hex') : null;
};

export function globalRateLimit(opts: GlobalLimitOptions, trustedProxy = false): MiddlewareHandler {
  const make = (limit: number): Limiter | null =>
    limit > 0 ? createLimiter({ limit, windowMs: WINDOW_MS, now: opts.now }) : null;
  const buckets = {
    user: make(opts.user),
    userMedia: make(opts.user * MEDIA_FACTOR),
    anon: make(opts.anon),
    anonMedia: make(opts.anon * MEDIA_FACTOR),
  };
  let warned = false;
  return createMiddleware(async (c, next) => {
    if (EXEMPT.has(c.req.path)) return next();
    let result: ReturnType<Limiter['hit']>;
    try {
      const bearer = bearerKey(c.req.header('authorization'));
      const session = bearer ?? sessionKey(c.req.header('cookie'), opts.sessionSecret);
      const media = c.req.path.startsWith('/api/media/');
      const limiter = session ? buckets[media ? 'userMedia' : 'user'] : buckets[media ? 'anonMedia' : 'anon'];
      if (!limiter) return next();
      result = limiter.hit(bearer ? `t:${bearer}` : session ? `s:${session}` : `ip:${clientIp(c, trustedProxy)}`);
    } catch (err) {
      // Never fail a request because the limiter broke.
      if (!warned) {
        warned = true;
        log.warn('global rate limit skipped: could not compute the key', { error: String(err) });
      }
      return next();
    }
    const headers = {
      'RateLimit-Limit': String(result.limit),
      'RateLimit-Remaining': String(result.remaining),
      'RateLimit-Reset': String(result.resetSeconds),
    };
    if (!result.allowed) {
      return c.json({ error: TOO_MANY }, 429, { ...headers, 'Retry-After': String(result.resetSeconds) });
    }
    await next();
    for (const [k, v] of Object.entries(headers)) c.res.headers.set(k, v);
  });
}
