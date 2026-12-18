// REST routes for comments and votes on shared recipes, and the admin's comment queue. Mounted under
// /engagement, not /recipes/{id}/..., so a signed-out visitor can read a Public recipe's comments.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, optionalUser, requireAdmin, requireUser, type UserVars, type ViewerVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { HiddenBody, ReportBody } from '@/moderation/schemas';
import { CommentModerationItem, Engagement, NewComment, NewReview, ReviewModerationItem, VoteBody } from './schemas';
import * as engagement from './service';

const tags: string[] = ['Engagement'];
const RecipeIdParam = z.object({ id: z.uuid() });
const CommentIdParam = z.object({ id: z.uuid() });
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const done = { 204: { description: 'Done' } } as const;

/** A few comments a minute is a conversation; more is a script. */
export const COMMENT_LIMIT = { limit: 10, windowMs: 60_000 } as const;
export const VOTE_LIMIT = { limit: 60, windowMs: 60_000 } as const;
export const COMMENT_REPORT_LIMIT = { limit: 10, windowMs: 3_600_000 } as const;
const TOO_MANY = { error: 'Too many requests. Try again in a minute.' };

const r = {
  get: createRoute({
    method: 'get',
    path: '/engagement/recipes/{id}',
    operationId: 'getEngagement',
    tags,
    summary: "A shared recipe's votes and comments; a 404 for a recipe you can't read",
    request: { params: RecipeIdParam },
    responses: { 200: jsonContent(Engagement, 'Votes and comments'), 403: errors[403], 404: errors[404] },
  }),
  comment: createRoute({
    method: 'post',
    path: '/engagement/recipes/{id}/comments',
    operationId: 'postComment',
    tags,
    summary: 'Comment on a shared recipe, or reply to a comment (one level)',
    request: { params: RecipeIdParam, ...jsonBody(NewComment) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 413: errors[413], 429: errors[429] },
  }),
  voteRecipe: createRoute({
    method: 'put',
    path: '/engagement/recipes/{id}/vote',
    operationId: 'voteOnRecipe',
    tags,
    summary: 'Up or down vote a recipe that is not yours; 0 takes the vote back',
    request: { params: RecipeIdParam, ...jsonBody(VoteBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  review: createRoute({
    method: 'put',
    path: '/engagement/recipes/{id}/review',
    operationId: 'saveReview',
    tags,
    summary: 'Rate a recipe that is not yours from 1 to 5, with optional words; saving again replaces your review',
    request: { params: RecipeIdParam, ...jsonBody(NewReview) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  unreview: createRoute({
    method: 'delete',
    path: '/engagement/recipes/{id}/review',
    operationId: 'deleteReview',
    tags,
    summary: 'Take back your review',
    request: { params: RecipeIdParam },
    responses: { ...done, ...signedIn },
  }),
  reportReview: createRoute({
    method: 'post',
    path: '/engagement/reviews/{id}/report',
    operationId: 'reportReview',
    tags,
    summary: "Report the words of someone else's rating to the admin. One report per person.",
    request: { params: CommentIdParam, ...jsonBody(ReportBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  reviewQueue: createRoute({
    method: 'get',
    path: '/admin/reviews',
    operationId: 'getReviewQueue',
    tags,
    summary: 'Ratings with open reports or hidden by an admin (admin only)',
    responses: { 200: jsonContent(z.array(ReviewModerationItem), 'The queue'), ...signedIn },
  }),
  hideReview: createRoute({
    method: 'put',
    path: '/admin/reviews/{id}/hidden',
    operationId: 'setReviewHidden',
    tags,
    summary: "Hide a rating's words and stars from everyone but its author, or show it again (admin only)",
    request: { params: CommentIdParam, ...jsonBody(HiddenBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  dismissReview: createRoute({
    method: 'post',
    path: '/admin/reviews/{id}/dismiss',
    operationId: 'dismissReviewReports',
    tags,
    summary: "Close a rating's open reports without acting on it (admin only)",
    request: { params: CommentIdParam },
    responses: { ...done, ...signedIn, 404: errors[404] },
  }),
  removeReview: createRoute({
    method: 'delete',
    path: '/admin/reviews/{id}',
    operationId: 'removeReview',
    tags,
    summary: 'Delete a rating for good (admin only)',
    request: { params: CommentIdParam },
    responses: { ...done, ...signedIn, 404: errors[404] },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/engagement/comments/{id}',
    operationId: 'deleteComment',
    tags,
    summary: 'Delete a comment and its replies: yours, one on your recipe, or any as the admin',
    request: { params: CommentIdParam },
    responses: { ...done, ...signedIn, 404: errors[404] },
  }),
  voteComment: createRoute({
    method: 'put',
    path: '/engagement/comments/{id}/vote',
    operationId: 'voteOnComment',
    tags,
    summary: "Up or down vote someone else's comment; 0 takes the vote back",
    request: { params: CommentIdParam, ...jsonBody(VoteBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  report: createRoute({
    method: 'post',
    path: '/engagement/comments/{id}/report',
    operationId: 'reportComment',
    tags,
    summary: "Report someone else's comment to the admin. One report per person; a repeat changes nothing.",
    request: { params: CommentIdParam, ...jsonBody(ReportBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404], 429: errors[429] },
  }),
  queue: createRoute({
    method: 'get',
    path: '/admin/comments',
    operationId: 'getCommentQueue',
    tags,
    summary: 'Comments with open reports or hidden by an admin (admin only)',
    responses: { 200: jsonContent(z.array(CommentModerationItem), 'The queue'), ...signedIn },
  }),
  hide: createRoute({
    method: 'put',
    path: '/admin/comments/{id}/hidden',
    operationId: 'setCommentHidden',
    tags,
    summary: 'Hide a comment from everyone but its author, or show it again (admin only)',
    request: { params: CommentIdParam, ...jsonBody(HiddenBody) },
    responses: { ...done, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  dismiss: createRoute({
    method: 'post',
    path: '/admin/comments/{id}/dismiss',
    operationId: 'dismissCommentReports',
    tags,
    summary: "Close a comment's open reports without acting on it (admin only)",
    request: { params: CommentIdParam },
    responses: { ...done, ...signedIn, 404: errors[404] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function engagementApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars & ViewerVars> {
  const db = (): Db => {
    if (!deps) throw new Error('engagement routes ran without a database');
    return deps.db;
  };
  const verified = { requireVerified: Boolean(deps?.requireEmailVerification) };
  const commentLimiter = createLimiter(COMMENT_LIMIT);
  const voteLimiter = createLimiter(VOTE_LIMIT);
  const reportLimiter = createLimiter(COMMENT_REPORT_LIMIT);
  const app = newApi<UserVars & ViewerVars>();
  app.get('/engagement/recipes/:id', optionalUser(deps?.auth, verified));
  app.use('/engagement/recipes/:id/:rest{.+}', requireUser(deps?.auth, verified));
  app.use('/engagement/comments/*', requireUser(deps?.auth, verified));
  app.use('/engagement/reviews/*', requireUser(deps?.auth, verified));
  app.use('/admin/comments', requireAdmin(deps?.auth));
  app.use('/admin/reviews', requireAdmin(deps?.auth));
  app.use('/admin/reviews/*', requireAdmin(deps?.auth));
  app.use('/admin/comments/*', requireAdmin(deps?.auth));
  app.on(['POST', 'PUT'], ['/engagement/*', '/admin/comments/*', '/admin/reviews/*'], writeLimit);
  return app
    .openapi(r.get, async (c) => c.json(await engagement.overview(db(), c.req.valid('param').id, c.var.viewerId), 200))
    .openapi(r.comment, async (c) => {
      if (!commentLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.postComment(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .openapi(r.voteRecipe, async (c) => {
      if (!voteLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.voteOnRecipe(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json').value);
      return c.body(null, 204);
    })
    .openapi(r.review, async (c) => {
      if (!voteLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.saveReview(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .openapi(r.unreview, async (c) => {
      await engagement.deleteReview(db(), c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.remove, async (c) => {
      await engagement.deleteComment(db(), c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.voteComment, async (c) => {
      if (!voteLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.voteOnComment(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json').value);
      return c.body(null, 204);
    })
    .openapi(r.report, async (c) => {
      if (!reportLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.reportComment(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .openapi(r.reportReview, async (c) => {
      if (!reportLimiter.allow(c.var.userId)) return c.json(TOO_MANY, 429);
      await engagement.reportReview(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json'));
      return c.body(null, 204);
    })
    .openapi(r.reviewQueue, async (c) => c.json(await engagement.reviewQueue(db()), 200))
    .openapi(r.hideReview, async (c) => {
      await engagement.setReviewHidden(db(), c.req.valid('param').id, c.req.valid('json').hidden);
      return c.body(null, 204);
    })
    .openapi(r.dismissReview, async (c) => {
      await engagement.dismissReviewReports(db(), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.removeReview, async (c) => {
      await engagement.removeReview(db(), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.queue, async (c) => c.json(await engagement.commentQueue(db()), 200))
    .openapi(r.hide, async (c) => {
      await engagement.setCommentHidden(db(), c.req.valid('param').id, c.req.valid('json').hidden);
      return c.body(null, 204);
    })
    .openapi(r.dismiss, async (c) => {
      await engagement.dismissCommentReports(db(), c.req.valid('param').id);
      return c.body(null, 204);
    });
}
