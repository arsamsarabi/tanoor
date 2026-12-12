// REST routes for the signed-in cook's dietary preferences. Thin: the repository holds the only rule
// (one row per user), so there is no service.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { type Db, repo } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { Preferences } from './schemas';

const tags: string[] = ['Preferences'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;

const r = {
  get: createRoute({
    method: 'get',
    path: '/me/preferences',
    operationId: 'getPreferences',
    tags,
    summary: 'Your diets and allergens; empty until saved',
    responses: { 200: jsonContent(Preferences, 'Your preferences'), ...signedIn },
  }),
  put: createRoute({
    method: 'put',
    path: '/me/preferences',
    operationId: 'savePreferences',
    tags,
    summary: 'Save your diets and allergens',
    request: jsonBody(Preferences),
    responses: { 200: jsonContent(Preferences, 'Your preferences'), 400: errors[400], ...signedIn, 413: errors[413] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function preferencesApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/me/preferences', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  app.put('/me/preferences', writeLimit);
  const db = (): Db => {
    if (!deps) throw new Error('preference routes ran without a database');
    return deps.db;
  };
  return app
    .openapi(r.get, async (c) => c.json(await repo.findPreferences(db(), c.var.userId), 200))
    .openapi(r.put, async (c) => {
      const { suitableForDiet, allergens, measurement } = c.req.valid('json');
      // Saved without repeats, so a list never holds the same label twice.
      const values = {
        suitableForDiet: [...new Set(suitableForDiet)],
        allergens: [...new Set(allergens)],
        measurement,
      };
      return c.json(await repo.upsertPreferences(db(), c.var.userId, values), 200);
    });
}
