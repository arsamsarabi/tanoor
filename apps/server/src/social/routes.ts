// Following cooks and blocking them (Phase 6). Following goes by a cook's public page address, so a cook
// who has not turned their page on cannot be followed or found. All of it needs the instance's social switch.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type Db, repo } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { BlockedId, BlockTarget, FollowHandle, FollowTarget, Social } from './schemas';

const tags: string[] = ['Social'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;

export const SOCIAL_OFF = 'Following is turned off on this Tanoor.';
export const NO_SELF = "You can't follow or block yourself.";
export const NO_SUCH_COOK = 'No such cook.';

/** A person follows a few cooks a minute; a script follows hundreds. */
export const FOLLOW_LIMIT = { limit: 30, windowMs: 60_000 } as const;

const done = { 204: { description: 'Done' } } as const;

const r = {
  get: createRoute({
    method: 'get',
    path: '/social',
    operationId: 'getSocial',
    tags,
    summary: 'Whom you follow, how many follow you, and whom you blocked',
    responses: { 200: jsonContent(Social, 'Your follows and blocks'), ...signedIn },
  }),
  follow: createRoute({
    method: 'post',
    path: '/social/follows',
    operationId: 'followCook',
    tags,
    summary:
      'Follow a cook by their public page address. Open to anyone; nothing is sent to them. Doing it twice is fine.',
    request: jsonBody(FollowTarget),
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  unfollow: createRoute({
    method: 'delete',
    path: '/social/follows/{handle}',
    operationId: 'unfollowCook',
    tags,
    summary: 'Stop following a cook',
    request: { params: FollowHandle },
    responses: { ...done, ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  block: createRoute({
    method: 'post',
    path: '/social/blocks',
    operationId: 'blockCook',
    tags,
    summary: 'Block a cook: any follow between you ends, and neither of you can follow the other',
    request: jsonBody(BlockTarget),
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  unblock: createRoute({
    method: 'delete',
    path: '/social/blocks/{id}',
    operationId: 'unblockCook',
    tags,
    summary: 'Lift a block. Earlier follows stay ended.',
    request: { params: BlockedId },
    responses: { ...done, ...signedIn, 429: errors[429] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function socialApi(deps?: { db: Db; auth: Auth; requireEmailVerification: boolean }): OpenAPIHono<UserVars> {
  const db = (): Db => {
    if (!deps) throw new Error('social routes ran without a database');
    return deps.db;
  };
  const limiter = createLimiter(FOLLOW_LIMIT);
  const app = newApi<UserVars>();
  app.use('/social/*', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  app.use('/social/*', writeLimit);

  /** The cook behind a handle (or, to block, an id), or an error. Never the caller themself. */
  const target = async (who: { handle?: string; userId?: string }, userId: string): Promise<string> => {
    if (!(await repo.findInstanceSettings(db())).social) throw new ForbiddenError(SOCIAL_OFF);
    const id = who.handle ? (await repo.findPublicProfile(db(), who.handle))?.userId : who.userId;
    if (!id || (!who.handle && (await repo.findUserName(db(), id)) === undefined))
      throw new NotFoundError(NO_SUCH_COOK);
    if (id === userId) throw new ValidationError(NO_SELF);
    return id;
  };

  return app
    .openapi(r.get, async (c) => {
      const userId = c.var.userId;
      const [following, followerCount, followers, blocked] = await Promise.all([
        repo.listFollowing(db(), userId),
        repo.countFollowers(db(), userId),
        repo.listFollowers(db(), userId, 100),
        repo.listBlocked(db(), userId),
      ]);
      return c.json({ following, followerCount, followers, blocked }, 200);
    })
    .openapi(r.follow, async (c) => {
      if (!limiter.allow(c.var.userId)) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const id = await target(c.req.valid('json'), c.var.userId);
      // A block either way makes this a quiet no-op: the page shows "Follow" again and says nothing more.
      await repo.follow(db(), c.var.userId, id);
      return c.body(null, 204);
    })
    .openapi(r.unfollow, async (c) => {
      if (!limiter.allow(c.var.userId)) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const found = await repo.findPublicProfile(db(), c.req.valid('param').handle);
      if (found) await repo.unfollow(db(), c.var.userId, found.userId);
      return c.body(null, 204);
    })
    .openapi(r.block, async (c) => {
      if (!limiter.allow(c.var.userId)) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
      const id = await target(c.req.valid('json'), c.var.userId);
      await db().transaction((tx) => repo.block(tx, c.var.userId, id));
      return c.body(null, 204);
    })
    .openapi(r.unblock, async (c) => {
      if (!limiter.allow(c.var.userId)) return c.json({ error: 'Too many requests. Try again in a minute.' }, 429);
      await repo.unblock(db(), c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    });
}
