// Maps errors to HTTP responses, in one place: domain errors to 404/400/409, HTTPException passes
// through, anything else is logged and becomes an opaque 500.
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { errorFields, log } from '@tanoor/core/log';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

export function handleError(err: Error, c: Context): Response {
  if (err instanceof NotFoundError) return c.json({ error: err.message }, 404);
  if (err instanceof ValidationError) return c.json({ error: err.message }, 400);
  if (err instanceof ForbiddenError) return c.json({ error: err.message }, 403);
  if (err instanceof ConflictError) return c.json({ error: err.message }, 409);
  if (err instanceof HTTPException) return err.res ? err.getResponse() : c.json({ error: err.message }, err.status);
  // Drizzle's own message embeds the bound params (tokens, emails): log only the driver error beneath it.
  const fields =
    err.name === 'DrizzleQueryError' && err.cause instanceof Error
      ? { ...errorFields(err.cause), query: 'redacted' }
      : errorFields(err);
  // A feed's address is its secret.
  const path = c.req.path.startsWith('/feeds/') ? '/feeds/redacted' : c.req.path;
  log.error('unhandled error', { method: c.req.method, path, ...fields });
  return c.json({ error: 'Internal server error' }, 500);
}
