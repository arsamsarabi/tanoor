// POST /views/recipes/{id}: the web app tells the server a shared recipe was read. It always answers 204 for a
// recipe the caller may read, whether or not the view counted, so it can't be used to probe the rules.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { type Auth, optionalUser, type ViewerVars } from '@/auth';
import { clientIp } from '@/http/client-ip';
import { errorResponses as errors, newApi } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { RecipeId } from '@/recipes/schemas';
import { recordRecipeView } from './service';

const view = createRoute({
  method: 'post',
  path: '/views/recipes/{id}',
  operationId: 'recordRecipeView',
  tags: ['Recipes'],
  summary:
    'Tell the server a shared recipe was read. Counts once per visitor per day; never for its owner or a crawler.',
  request: { params: RecipeId },
  responses: { 204: { description: 'Received' }, 404: errors[404], 429: errors[429] },
});

/** Generous for a reader, tight for a script: a person opens a handful of recipes a minute. */
export const VIEW_LIMIT = { limit: 30, windowMs: 60_000 } as const;

export function viewsApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  trustedProxy?: boolean;
  /** Keys the visitor hash. */
  secret: string;
  /** TANOOR_VIEW_COUNTS: off, the route still answers but nothing is counted. */
  enabled: boolean;
}): OpenAPIHono<ViewerVars> {
  const db = (): Db => {
    if (!deps) throw new Error('view routes ran without a database');
    return deps.db;
  };
  const limiter = createLimiter(VIEW_LIMIT);
  const app = newApi<ViewerVars>();
  app.use('/views/recipes/:id', optionalUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  app.use('/views/recipes/:id', async (c: Context<{ Variables: ViewerVars['Variables'] }>, next) => {
    const key = c.var.viewerId ?? clientIp(c, deps?.trustedProxy);
    if (!limiter.allow(key)) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
    await next();
  });
  return app.openapi(view, async (c) => {
    const { viewerId } = c.var;
    if (!deps?.enabled) return c.body(null, 204);
    await recordRecipeView(db(), deps.secret, {
      recipeId: c.req.valid('param').id,
      viewerId,
      ip: clientIp(c, deps.trustedProxy),
      userAgent: c.req.header('user-agent'),
      purpose: c.req.header('sec-purpose') ?? c.req.header('purpose'),
      fetchSite: c.req.header('sec-fetch-site'),
    });
    return c.body(null, 204);
  });
}
