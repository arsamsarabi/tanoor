// REST routes for the signed-in cook's private note on a recipe they can read. Thin: the only rules are
// "session user only" (the repository keys by it) and "recipe readable by you, else 404" (as for recipes).
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { NotFoundError } from '@tanoor/core/errors';
import { canRead } from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { RecipeId } from '@/recipes/schemas';
import { CookingNote, CookingNoteInput } from './schemas';

const tags: string[] = ['Cooking'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;

const r = {
  get: createRoute({
    method: 'get',
    path: '/recipes/{id}/cooking-note',
    operationId: 'getCookingNote',
    tags,
    summary: 'Your private note on a recipe you can read; empty until saved',
    request: { params: RecipeId },
    responses: { 200: jsonContent(CookingNote, 'Your note'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  put: createRoute({
    method: 'put',
    path: '/recipes/{id}/cooking-note',
    operationId: 'saveCookingNote',
    tags,
    summary: 'Save your private note; empty text removes it. Writes no recipe version.',
    request: { params: RecipeId, ...jsonBody(CookingNoteInput) },
    responses: {
      200: jsonContent(CookingNote, 'Your note'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      413: errors[413],
    },
  }),
};

const view = (row: repo.CookingNoteRow): { text: string; dateModified: string | null } => ({
  text: row.text,
  dateModified: row.dateModified?.toISOString() ?? null,
});

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function cookingNotesApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use(
    '/recipes/:id/cooking-note',
    requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }),
  );
  app.put('/recipes/:id/cooking-note', writeLimit);
  const db = (): Db => {
    if (!deps) throw new Error('cooking note routes ran without a database');
    return deps.db;
  };
  // A recipe you can't read is "not found", so a note can't be attached to, or probe, a Private recipe.
  const readable = async (id: string, userId: string): Promise<void> => {
    const row = await repo.findRecipe(db(), id);
    if (!row || !canRead(row, userId)) throw new NotFoundError('Recipe not found');
  };
  return app
    .openapi(r.get, async (c) => {
      const { id } = c.req.valid('param');
      await readable(id, c.var.userId);
      return c.json(view(await repo.findCookingNote(db(), c.var.userId, id)), 200);
    })
    .openapi(r.put, async (c) => {
      const { id } = c.req.valid('param');
      await readable(id, c.var.userId);
      return c.json(view(await repo.saveCookingNote(db(), c.var.userId, id, c.req.valid('json').text)), 200);
    });
}
