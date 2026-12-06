// Maps errors to HTTP responses, in one place. @tanoor/core has no domain errors yet, so for now:
// HTTPException passes through, anything else is logged and becomes an opaque 500.
import { errorFields, log } from '@tanoor/core/log';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

export function handleError(err: Error, c: Context): Response {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  log.error('unhandled error', { method: c.req.method, path: c.req.path, ...errorFields(err) });
  return c.json({ error: 'Internal server error' }, 500);
}
