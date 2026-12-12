// REST routes for reporting a recipe (any signed-in user) and the admin's moderation queue, actions and usage.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, requireAdmin, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { HiddenBody, ModerationItem, ReportBody, Usage } from './schemas';
import * as moderation from './service';

const tags: string[] = ['Moderation'];
const admin = { 401: errors[401], 403: errors[403] } as const;
const Id = z.object({ id: z.uuid() });

const r = {
  report: createRoute({
    method: 'post',
    path: '/recipes/{id}/report',
    operationId: 'reportRecipe',
    tags,
    summary: 'Report a recipe you can read to the admin. One report per person; a repeat changes nothing.',
    request: { params: Id, ...jsonBody(ReportBody) },
    responses: {
      204: { description: 'Reported' },
      400: errors[400],
      ...admin,
      404: errors[404],
      413: errors[413],
      429: errors[429],
    },
  }),
  queue: createRoute({
    method: 'get',
    path: '/admin/moderation',
    operationId: 'getModerationQueue',
    tags,
    summary: 'Recipes with open reports or hidden by an admin (admin only)',
    responses: { 200: jsonContent(z.array(ModerationItem), 'The queue'), ...admin },
  }),
  hide: createRoute({
    method: 'put',
    path: '/admin/recipes/{id}/hidden',
    operationId: 'setRecipeHidden',
    tags,
    summary: 'Hide a recipe from everyone but its owner, or show it again (admin only)',
    request: { params: Id, ...jsonBody(HiddenBody) },
    responses: { 204: { description: 'Done' }, 400: errors[400], ...admin, 404: errors[404] },
  }),
  dismiss: createRoute({
    method: 'post',
    path: '/admin/recipes/{id}/dismiss',
    operationId: 'dismissRecipeReports',
    tags,
    summary: "Close a recipe's open reports without acting on it (admin only)",
    request: { params: Id },
    responses: { 204: { description: 'Done' }, ...admin, 404: errors[404] },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/admin/recipes/{id}',
    operationId: 'removeRecipeAsAdmin',
    tags,
    summary: 'Delete a recipe whoever owns it (admin only)',
    request: { params: Id },
    responses: { 204: { description: 'Deleted' }, ...admin, 404: errors[404] },
  }),
  usage: createRoute({
    method: 'get',
    path: '/admin/usage',
    operationId: 'getUsage',
    tags,
    summary: 'Accounts and photo storage against the soft limits (admin only)',
    responses: { 200: jsonContent(Usage, 'Usage'), ...admin },
  }),
};

/** 10 reports an hour per account: enough for honest use, too few to flood the queue. */
export const REPORT_LIMIT = { limit: 10, windowMs: 3_600_000 } as const;

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function moderationApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  softLimits: moderation.SoftLimits;
}): OpenAPIHono<UserVars> {
  const db = (): Db => {
    if (!deps) throw new Error('moderation routes ran without a database');
    return deps.db;
  };
  const limiter = createLimiter(REPORT_LIMIT);
  const app = newApi<UserVars>();
  app.use('/recipes/:id/report', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  // Counted before the body is parsed or the database is touched.
  app.use('/recipes/:id/report', async (c, next) => {
    if (c.req.method === 'POST' && !limiter.allow(c.var.userId))
      return c.json({ error: 'Too many reports. Try again later.' }, 429);
    await next();
  });
  app.post('/recipes/:id/report', writeLimit);
  app.use('/admin/moderation', requireAdmin(deps?.auth));
  app.use('/admin/usage', requireAdmin(deps?.auth));
  app.use('/admin/recipes/*', requireAdmin(deps?.auth));
  app.on(['PUT', 'POST'], '/admin/recipes/*', writeLimit);
  return app
    .openapi(r.report, async (c) => {
      await moderation.reportRecipe(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .openapi(r.queue, async (c) => c.json(await moderation.moderationQueue(db()), 200))
    .openapi(r.hide, async (c) => {
      await moderation.setHidden(db(), c.req.valid('param').id, c.req.valid('json').hidden);
      return c.body(null, 204);
    })
    .openapi(r.dismiss, async (c) => {
      await moderation.dismissReports(db(), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.remove, async (c) => {
      await moderation.removeRecipe(db(), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.usage, async (c) => {
      if (!deps) throw new Error('moderation routes ran without a database');
      return c.json(await moderation.usage(deps.db, deps.softLimits), 200);
    });
}
