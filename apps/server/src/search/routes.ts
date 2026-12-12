// GET /explore: Public recipes for anyone signed in, and for visitors when the instance allows it.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { type Auth, NOT_SIGNED_IN, optionalUser, type ViewerVars } from '@/auth';
import { clientIp } from '@/http/client-ip';
import { errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { ExplorePage, ExploreQuery } from './schemas';
import { exploreOpenTo, searchExplore } from './service';

const explore = createRoute({
  method: 'get',
  path: '/explore',
  operationId: 'exploreRecipes',
  tags: ['Explore'],
  summary:
    'Public recipes, filtered and sorted. Visitors need the instance to allow it (401 otherwise); they are rate limited.',
  request: { query: ExploreQuery },
  responses: {
    200: jsonContent(ExplorePage, 'A page of Public recipes'),
    400: errors[400],
    401: errors[401],
    429: errors[429],
  },
});

/** Visitors get 60 requests a minute per address; signed-in users 300 per account (the queries are the costly part). */
export const VISITOR_LIMIT = { limit: 60, windowMs: 60_000 } as const;
export const USER_LIMIT = { limit: 300, windowMs: 60_000 } as const;

export function searchApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  trustedProxy?: boolean;
}): OpenAPIHono<ViewerVars> {
  const db = (): Db => {
    if (!deps) throw new Error('explore routes ran without a database');
    return deps.db;
  };
  const limiter = createLimiter(VISITOR_LIMIT);
  const userLimiter = createLimiter(USER_LIMIT);
  const app = newApi<ViewerVars>();
  app.use('/explore', optionalUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  // Checked before validation and the database: a flood costs a map lookup.
  app.use('/explore', async (c: Context<{ Variables: ViewerVars['Variables'] }>, next) => {
    const { viewerId } = c.var;
    const allowed = viewerId === null ? limiter.allow(clientIp(c, deps?.trustedProxy)) : userLimiter.allow(viewerId);
    if (!allowed) {
      return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
    }
    await next();
  });
  return app.openapi(explore, async (c) => {
    const viewerId = c.var.viewerId;
    if (!(await exploreOpenTo(db(), viewerId))) return c.json({ error: NOT_SIGNED_IN }, 401);
    return c.json(await searchExplore(db(), viewerId, c.req.valid('query')), 200);
  });
}
