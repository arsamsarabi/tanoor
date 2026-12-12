// The signed-in user's export of their own recipes. Session only: the owner is always the session user.

import { Readable } from 'node:stream';
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { MediaStorage } from '@tanoor/media';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { ApiError, errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createExport } from './export-service';
import { createLimiter } from './rate-limit';

const tags: string[] = ['Account'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
export const EXPORTS_PER_MINUTE = 5;
export const TOO_MANY = 'You exported a moment ago. Try again in a minute.';

const r = createRoute({
  method: 'get',
  path: '/me/export',
  operationId: 'exportMyRecipes',
  tags,
  summary: 'Download your own recipes and their photos as a tar.gz bundle',
  responses: {
    200: {
      description: 'The export bundle',
      content: { 'application/gzip': { schema: z.string().openapi({ format: 'binary' }) } },
    },
    ...signedIn,
    429: jsonContent(ApiError, 'Too many exports'),
  },
});

/** Without `deps` (the OpenAPI dump) the route is described but never runs. */
export function exportApi(deps?: {
  db: Db;
  auth: Auth;
  storage: MediaStorage;
  appUrl: string;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/me/export', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  const allow = createLimiter(EXPORTS_PER_MINUTE);
  return app.openapi(r, async (c) => {
    if (!deps) throw new Error('export route ran without a database');
    if (!allow(c.var.userId)) return c.json({ error: TOO_MANY }, 429);
    const { filename, body } = await createExport(deps, c.var.userId);
    return c.body(Readable.toWeb(body) as ReadableStream<Uint8Array>, 200, {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    });
  });
}
