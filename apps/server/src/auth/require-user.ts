// Middleware for routes that need a signed-in user (c.var.userId) or the instance admin.
// While email confirmation is required, an unconfirmed account counts as not allowed (403), which
// covers sessions made before the setting was switched on. Recipe APIs use requireUser, or optionalUser for reads open to signed-out visitors.
import type { MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { Auth } from './auth';

export interface UserVars {
  Variables: { userId: string };
}

export interface ViewerVars {
  Variables: { viewerId: string | null };
}

export const NOT_SIGNED_IN = 'Not signed in';
export const CONFIRM_EMAIL_FIRST = 'Confirm your email address first';
export const ADMIN_ONLY = 'Only the admin can do that';

const sessionRole = (user: object): string | undefined =>
  'role' in user && typeof user.role === 'string' ? user.role : undefined;

/** Without `auth` (the OpenAPI dump) every request is signed out. */
export function requireUser(
  auth: Auth | undefined,
  opts: { requireVerified?: boolean } = {},
): MiddlewareHandler<UserVars> {
  return createMiddleware<UserVars>(async (c, next) => {
    const session = auth && (await auth.api.getSession({ headers: c.req.raw.headers }));
    if (!session) return c.json({ error: NOT_SIGNED_IN }, 401);
    if (opts.requireVerified && !session.user.emailVerified) return c.json({ error: CONFIRM_EMAIL_FIRST }, 403);
    c.set('userId', session.user.id);
    await next();
  });
}

/**
 * For reads open to signed-out visitors: sets viewerId, or null when signed out or, while confirmation
 * is required, unconfirmed. Never refuses; the route decides with canRead.
 */
export function optionalUser(
  auth: Auth | undefined,
  opts: { requireVerified?: boolean } = {},
): MiddlewareHandler<ViewerVars> {
  return createMiddleware<ViewerVars>(async (c, next) => {
    const session = auth && (await auth.api.getSession({ headers: c.req.raw.headers }));
    const allowed = session && (!opts.requireVerified || session.user.emailVerified);
    c.set('viewerId', allowed ? session.user.id : null);
    await next();
  });
}

/** Like requireUser, but only for the instance admin: 401 signed out, 403 for everyone else. */
export function requireAdmin(auth: Auth | undefined): MiddlewareHandler<UserVars> {
  return createMiddleware<UserVars>(async (c, next) => {
    const session = auth && (await auth.api.getSession({ headers: c.req.raw.headers }));
    if (!session) return c.json({ error: NOT_SIGNED_IN }, 401);
    // The role is read from the users row on every request, never from the client.
    if (sessionRole(session.user) !== 'admin') return c.json({ error: ADMIN_ONLY }, 403);
    c.set('userId', session.user.id);
    await next();
  });
}
