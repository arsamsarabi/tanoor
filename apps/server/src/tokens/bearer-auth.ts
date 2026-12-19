// `Authorization: Bearer tnr_...` on /api: finds the token, checks it, and sets `c.var.apiToken`, which
// requireUser and optionalUser read in place of the session, so services never know the difference. A token
// is a session with fewer permissions: only routes the route policy lists, only with a scope the token holds,
// and the same readableBy rules as for a person. Unknown, revoked, expired and banned-owner tokens are 401.
import type { Db } from '@tanoor/db';
import { repo } from '@tanoor/db';
import type { MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';
import { failureLimit } from '@/calendar/failure-limit';
import { clientIp } from '@/http/client-ip';
import { ANY_TOKEN, ROUTE_POLICY, type RouteLookup, SESSION_ONLY } from './route-policy';
import { bearerSecret, hashTokenSecret, SECRET_PATTERN, sameHash } from './secrets';
import type { TokenLimiter } from './token-limit';

export const BAD_TOKEN = 'Invalid or expired API token';
export const SESSION_ROUTE = 'API tokens cannot use this route';
const TOO_MANY = 'Too many requests. Try again in a moment.';
/** Wrong secrets per address per minute before it is refused, so made-up tokens cannot be tried without end. */
const GUESSES_PER_MINUTE = 20;
const USED_EVERY_MS = 60_000;

export interface BearerOptions {
  readonly db: Db;
  readonly lookup: RouteLookup;
  readonly limiter: TokenLimiter;
  readonly trustedProxy?: boolean | undefined;
  readonly now?: () => number;
}

export function bearerAuth(opts: BearerOptions): MiddlewareHandler {
  const { db, now = Date.now } = opts;
  const guesses = failureLimit(GUESSES_PER_MINUTE, 60_000);
  return createMiddleware(async (c, next) => {
    const secret = bearerSecret(c.req.header('authorization'));
    if (!secret) return next();
    const ip = clientIp(c, opts.trustedProxy);
    const t = now();
    if (guesses.blocked(ip, t)) {
      return c.json({ error: TOO_MANY }, 429, { 'Retry-After': '60' });
    }
    const hash = hashTokenSecret(secret);
    const row = SECRET_PATTERN.test(secret) ? await repo.findApiTokenByHash(db, hash) : undefined;
    const banned = row ? row.banned && (!row.banExpires || row.banExpires.getTime() > t) : false;
    if (
      !row ||
      !sameHash(row.secretHash, hash) ||
      row.revokedAt ||
      (row.expiresAt && row.expiresAt.getTime() <= t) ||
      banned
    ) {
      // A revoked or expired token is a stale one, not a guess: only unknown secrets count as failures.
      if (!row) guesses.fail(ip, t);
      return c.json({ error: BAD_TOKEN }, 401);
    }

    // c.req.path is /api/...; the policy keys are without the prefix.
    const method = c.req.method === 'HEAD' ? 'GET' : c.req.method;
    const key = await opts.lookup(method, c.req.path.replace(/^\/api(?=\/)/, ''));
    const policy = key ? ROUTE_POLICY[key] : undefined;
    if (!policy || policy === SESSION_ONLY) return c.json({ error: SESSION_ROUTE }, 403);
    // The MCP endpoint is not counted: each tool call it makes arrives here again, and that one is.
    if (policy === ANY_TOKEN) {
      c.set('apiToken', { id: row.id, userId: row.ownerUserId, emailVerified: row.emailVerified, scopes: row.scopes });
      return next();
    }
    if (!row.scopes.includes(policy)) return c.json({ error: `This token does not have the ${policy} scope` }, 403);

    const hit = await opts.limiter.hit(row.id);
    const headers: Record<string, string> = hit
      ? {
          'RateLimit-Limit': String(hit.limit),
          'RateLimit-Remaining': String(hit.remaining),
          'RateLimit-Reset': String(hit.resetSeconds),
        }
      : {};
    if (hit && !hit.allowed) {
      return c.json({ error: TOO_MANY }, 429, { ...headers, 'Retry-After': String(hit.resetSeconds) });
    }

    if (!row.lastUsedAt || t - row.lastUsedAt.getTime() > USED_EVERY_MS) {
      await repo.markApiTokenUsed(db, row.id, new Date(t));
    }
    c.set('apiToken', { id: row.id, userId: row.ownerUserId, emailVerified: row.emailVerified, scopes: row.scopes });
    await next();
    for (const [k, v] of Object.entries(headers)) c.res.headers.set(k, v);
  });
}
