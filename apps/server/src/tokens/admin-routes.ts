// The operator's view of API tokens: every token on the instance, with its owner and use, and a revoke switch.
// Admin and session only: requireAdmin refuses a token whatever the route policy says.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { NotFoundError } from '@tanoor/core/errors';
import { type Db, repo } from '@tanoor/db';
import { type Auth, requireAdmin, type UserVars } from '@/auth';
import { errorResponses as errors, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { AdminApiTokens, AdminTokenQuery, ApiTokenId } from './schemas';

const admin = { 401: errors[401], 403: errors[403] } as const;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const r = {
  list: createRoute({
    method: 'get',
    path: '/admin/api-tokens',
    operationId: 'listAllApiTokens',
    tags: ['API tokens'],
    summary: 'Every API token on this instance with its owner and use; or the busiest today (admin only)',
    request: { query: AdminTokenQuery },
    responses: { 200: jsonContent(AdminApiTokens, 'A page of tokens'), 400: errors[400], ...admin },
  }),
  revoke: createRoute({
    method: 'delete',
    path: '/admin/api-tokens/{id}',
    operationId: 'revokeApiTokenAsAdmin',
    tags: ['API tokens'],
    summary: 'Revoke anyone’s token at once (admin only)',
    request: { params: ApiTokenId },
    responses: { 204: { description: 'Revoked' }, ...admin, 404: errors[404] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function adminTokensApi(deps?: { db: Db; auth: Auth; now?: () => number }): OpenAPIHono<UserVars> {
  const need = (): NonNullable<typeof deps> => {
    if (!deps) throw new Error('admin token routes ran without a database');
    return deps;
  };
  const app = newApi<UserVars>();
  // A prefix of its own: the guards in routes.ts cover /api-tokens only.
  for (const path of ['/admin/api-tokens', '/admin/api-tokens/*']) app.use(path, requireAdmin(deps?.auth));
  app.on(['DELETE'], '/admin/api-tokens/*', writeLimit);
  return app
    .openapi(r.list, async (c) => {
      const { sort, limit, offset } = c.req.valid('query');
      const t = (need().now ?? Date.now)();
      c.header('Cache-Control', 'no-store');
      const page = await repo.listAllApiTokens(need().db, {
        sort,
        limit,
        offset,
        dayStart: new Date(Math.floor(t / DAY_MS) * DAY_MS),
        minuteStart: new Date(Math.floor(t / MINUTE_MS) * MINUTE_MS),
      });
      const items = page.items.map((k) => ({
        id: k.id,
        ownerName: k.ownerName,
        ownerHandle: k.ownerHandle,
        name: k.name,
        prefix: k.prefix,
        scopes: k.scopes,
        dateCreated: k.dateCreated.toISOString(),
        lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
        expiresAt: k.expiresAt?.toISOString() ?? null,
        revokedAt: k.revokedAt?.toISOString() ?? null,
        requestsToday: k.requestsToday,
        requestsThisMinute: k.requestsThisMinute,
      }));
      return c.json({ total: page.total, items }, 200);
    })
    .openapi(r.revoke, async (c) => {
      if (!(await repo.revokeApiTokenAsAdmin(need().db, c.req.valid('param').id, new Date()))) {
        throw new NotFoundError('Not found');
      }
      return c.body(null, 204);
    });
}
