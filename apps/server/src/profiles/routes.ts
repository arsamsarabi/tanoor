// A cook's public page: GET /profiles/{handle} and their Public recipes. Open to visitors under the same
// instance switch as Explore, and rate limited the same way.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { type Db, repo } from '@tanoor/db';
import type { Context } from 'hono';
import { type Auth, NOT_SIGNED_IN, optionalUser, type ViewerVars } from '@/auth';
import { clientIp } from '@/http/client-ip';
import { errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { ExplorePage, exploreOpenTo, exploreView } from '@/search';
import { USER_LIMIT, VISITOR_LIMIT } from '@/search/routes';
import { HandleParam, ProfileRecipesQuery, PublicProfile } from './schemas';

const tags: string[] = ['Profiles'];

const r = {
  get: createRoute({
    method: 'get',
    path: '/profiles/{handle}',
    operationId: 'getPublicProfile',
    tags,
    summary: "A cook's public page; 404 unless its owner turned it on",
    request: { params: HandleParam },
    responses: { 200: jsonContent(PublicProfile, 'The cook'), 401: errors[401], 404: errors[404], 429: errors[429] },
  }),
  recipes: createRoute({
    method: 'get',
    path: '/profiles/{handle}/recipes',
    operationId: 'getPublicProfileRecipes',
    tags,
    summary: "A cook's Public recipes, newest first; with their Followers recipes when you follow them",
    request: { params: HandleParam, query: ProfileRecipesQuery },
    responses: {
      200: jsonContent(ExplorePage, 'A page of their Public recipes'),
      400: errors[400],
      401: errors[401],
      404: errors[404],
      429: errors[429],
    },
  }),
};

export function profilesApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  trustedProxy?: boolean;
}): OpenAPIHono<ViewerVars> {
  const db = (): Db => {
    if (!deps) throw new Error('profile routes ran without a database');
    return deps.db;
  };
  const limiter = createLimiter(VISITOR_LIMIT);
  const userLimiter = createLimiter(USER_LIMIT);
  const app = newApi<ViewerVars>();
  app.use('/profiles/*', optionalUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  app.use('/profiles/*', async (c: Context<{ Variables: ViewerVars['Variables'] }>, next) => {
    const { viewerId } = c.var;
    const allowed = viewerId === null ? limiter.allow(clientIp(c, deps?.trustedProxy)) : userLimiter.allow(viewerId);
    if (!allowed) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
    await next();
  });
  return app
    .openapi(r.get, async (c) => {
      if (!(await exploreOpenTo(db(), c.var.viewerId))) return c.json({ error: NOT_SIGNED_IN }, 401);
      const found = await repo.findPublicProfile(db(), c.req.valid('param').handle);
      if (!found) return c.json({ error: 'No such cook.' }, 404);
      const { handle, name, bio, image } = found;
      const { viewerId } = c.var;
      const viewer =
        viewerId === null
          ? null
          : { self: viewerId === found.userId, ...(await repo.relationOf(db(), viewerId, found.userId)) };
      return c.json({ handle, name, bio, image, viewer }, 200);
    })
    .openapi(r.recipes, async (c) => {
      const { viewerId } = c.var;
      if (!(await exploreOpenTo(db(), viewerId))) return c.json({ error: NOT_SIGNED_IN }, 401);
      const found = await repo.findPublicProfile(db(), c.req.valid('param').handle);
      if (!found) return c.json({ error: 'No such cook.' }, 404);
      const { limit, offset } = c.req.valid('query');
      const result = await repo.searchRecipes(db())(
        { kind: 'cook', viewerId },
        { terms: [], ingredients: [], diet: [], allergenFree: [], authorId: found.userId },
        { limit, offset, sort: 'newest' },
      );
      return c.json({ items: result.rows.map(exploreView), nextOffset: result.nextOffset }, 200);
    });
}
