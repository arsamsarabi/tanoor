// REST routes for API tokens. All need a signed-in session: a token never opens them.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { ForbiddenError } from '@tanoor/core/errors';
import type { Db } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { ApiTokenId, ApiTokens, CreatedApiToken, NewApiToken } from './schemas';
import * as tokens from './service';

const tags = ['API tokens'];
/** Better Auth's own age for a fresh session. */
const SIGNED_IN_WITHIN_MS = 24 * 60 * 60_000;
export const CREATE_LIMIT = { limit: 10, windowMs: 3_600_000 } as const;
const signedIn = { 401: errors[401], 403: errors[403] } as const;

const r = {
  list: createRoute({
    method: 'get',
    path: '/api-tokens',
    operationId: 'listApiTokens',
    tags,
    summary: 'Your API tokens, and what a new one may be given',
    responses: { 200: jsonContent(ApiTokens, 'Your tokens'), ...signedIn },
  }),
  create: createRoute({
    method: 'post',
    path: '/api-tokens',
    operationId: 'createApiToken',
    tags,
    summary: 'Make an API token; its secret is in this response only',
    request: jsonBody(NewApiToken),
    responses: {
      201: jsonContent(CreatedApiToken, 'The token and its secret'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      409: errors[409],
      413: errors[413],
      429: errors[429],
    },
  }),
  revoke: createRoute({
    method: 'delete',
    path: '/api-tokens/{id}',
    operationId: 'revokeApiToken',
    tags,
    summary: 'Revoke a token of yours; it stops working at once',
    request: { params: ApiTokenId },
    responses: { 204: { description: 'Revoked' }, ...signedIn, 404: errors[404] },
  }),
};

export interface TokenRouteDeps {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  settings: tokens.TokenSettings;
}

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function tokensApi(deps?: TokenRouteDeps): OpenAPIHono<UserVars> {
  const need = (): TokenRouteDeps => {
    if (!deps) throw new Error('token routes ran without a database');
    return deps;
  };
  const app = newApi<UserVars>();
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  for (const path of ['/api-tokens', '/api-tokens/*']) app.use(path, user);
  app.on(['POST'], '/api-tokens', writeLimit);
  const makeLimit = createLimiter(CREATE_LIMIT);

  return app
    .openapi(r.list, async (c) => {
      const { db, settings } = need();
      c.header('Cache-Control', 'no-store');
      return c.json(await tokens.listTokens(db, settings, c.var.userId), 200);
    })
    .openapi(r.create, async (c) => {
      const { db, auth, settings } = need();
      // A secret outlives the session that made it: an admin acting as someone may not make one, and neither
      // may a session signed in long ago.
      const found = await auth.api.getSession({ headers: c.req.raw.headers });
      if (found && 'impersonatedBy' in found.session && found.session.impersonatedBy) {
        throw new ForbiddenError('Sign in as yourself to make a token.');
      }
      if (!found || Date.now() - new Date(found.session.createdAt).getTime() > SIGNED_IN_WITHIN_MS) {
        throw new ForbiddenError('To make a token, sign out and sign in again.');
      }
      if (!makeLimit.allow(c.var.userId)) {
        return c.json({ error: 'Too many tokens made. Try again in an hour.' }, 429);
      }
      c.header('Cache-Control', 'no-store');
      return c.json(await tokens.createToken(db, settings, c.var.userId, c.req.valid('json')), 201);
    })
    .openapi(r.revoke, async (c) => {
      await tokens.revokeToken(need().db, c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    });
}
