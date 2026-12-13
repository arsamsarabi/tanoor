// REST routes for recipes: the library, create, read, edit, delete, visibility, history and adaptations.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, optionalUser, requireUser, type UserVars, type ViewerVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { LibraryQuery, RecipeSummaryPage, searchOwn } from '@/search';
import * as recipes from './recipes-service';
import {
  Recipe,
  RecipeCreate,
  RecipeEdit,
  RecipeId,
  RecipeVersion,
  RecipeVersionSummary,
  RestoreInput,
  VersionParams,
  VisibilityInput,
} from './schemas';
import { versionSummaryView, versionView } from './view';

const tags: string[] = ['Recipes'];
const tooLarge = { 413: errors[413] } as const;
const signedIn = { 401: errors[401], 403: errors[403] } as const;

const r = {
  list: createRoute({
    method: 'get',
    path: '/recipes',
    operationId: 'listRecipes',
    tags,
    summary:
      'Search your recipes: by text, ingredients, time, difficulty, cuisine, diet, allergens, labels and favourites',
    request: { query: LibraryQuery },
    responses: { 200: jsonContent(RecipeSummaryPage, 'A page of your recipes'), 400: errors[400], ...signedIn },
  }),
  create: createRoute({
    method: 'post',
    path: '/recipes',
    operationId: 'createRecipe',
    tags,
    summary: 'Create a Private recipe (version 1)',
    request: jsonBody(RecipeCreate),
    responses: { 201: jsonContent(Recipe, 'The new recipe'), 400: errors[400], ...signedIn, ...tooLarge },
  }),
  get: createRoute({
    method: 'get',
    path: '/recipes/{id}',
    operationId: 'getRecipe',
    tags,
    summary: 'A recipe you own, or one shared as Unlisted or Public (signed out too)',
    request: { params: RecipeId },
    responses: { 200: jsonContent(Recipe, 'The recipe'), 400: errors[400], 404: errors[404] },
  }),
  edit: createRoute({
    method: 'put',
    path: '/recipes/{id}',
    operationId: 'editRecipe',
    tags,
    summary: 'Save your recipe; writes a new version when anything changed',
    request: { params: RecipeId, ...jsonBody(RecipeEdit) },
    responses: {
      200: jsonContent(Recipe, 'The recipe after the save'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      409: errors[409],
      ...tooLarge,
    },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/recipes/{id}',
    operationId: 'deleteRecipe',
    tags,
    summary: 'Delete your recipe and its history',
    request: { params: RecipeId },
    responses: { 204: { description: 'Deleted' }, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  setVisibility: createRoute({
    method: 'put',
    path: '/recipes/{id}/visibility',
    operationId: 'setRecipeVisibility',
    tags,
    summary: 'Make your recipe Private, Unlisted or Public; sharing needs a cover. Writes no version.',
    request: { params: RecipeId, ...jsonBody(VisibilityInput) },
    responses: {
      200: jsonContent(Recipe, 'The recipe'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      ...tooLarge,
    },
  }),
  listVersions: createRoute({
    method: 'get',
    path: '/recipes/{id}/versions',
    operationId: 'listRecipeVersions',
    tags,
    summary: "Your recipe's versions, newest first, with editor, time and changed fields",
    request: { params: RecipeId },
    responses: {
      200: jsonContent(z.array(RecipeVersionSummary), 'Versions'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
    },
  }),
  getVersion: createRoute({
    method: 'get',
    path: '/recipes/{id}/versions/{version}',
    operationId: 'getRecipeVersion',
    tags,
    summary: 'One version of your recipe, with its read-only snapshot',
    request: { params: VersionParams },
    responses: { 200: jsonContent(RecipeVersion, 'The version'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  verify: createRoute({
    method: 'post',
    path: '/recipes/{id}/verify',
    operationId: 'verifyRecipe',
    tags,
    summary: 'Mark your imported recipe as checked; needs an ingredient and a step. Writes no version.',
    request: { params: RecipeId },
    responses: { 200: jsonContent(Recipe, 'The recipe'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  restore: createRoute({
    method: 'post',
    path: '/recipes/{id}/versions/{version}/restore',
    operationId: 'restoreRecipeVersion',
    tags,
    summary: 'Restore a version of your recipe as a new version; history is kept',
    request: { params: VersionParams, ...jsonBody(RestoreInput) },
    responses: {
      200: jsonContent(Recipe, 'The recipe after the restore'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      409: errors[409],
      ...tooLarge,
    },
  }),
  adapt: createRoute({
    method: 'post',
    path: '/recipes/{id}/adaptations',
    operationId: 'adaptRecipe',
    tags,
    summary: 'Copy a recipe you can read into a new Private recipe of yours that credits the original',
    request: { params: RecipeId },
    responses: { 201: jsonContent(Recipe, 'The adaptation'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function recipesApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars & ViewerVars> {
  const verified = { requireVerified: Boolean(deps?.requireEmailVerification) };
  const db = (): Db => {
    if (!deps) throw new Error('recipe routes ran without a database');
    return deps.db;
  };
  const app = newApi<UserVars & ViewerVars>();
  const user = requireUser(deps?.auth, verified);
  // GET /recipes/{id} is open to signed-out visitors; every other recipe route needs an account.
  app.use('/recipes', user);
  app.on(['PUT', 'DELETE'], '/recipes/:id', user);
  app.get('/recipes/:id', optionalUser(deps?.auth, verified));
  app.use('/recipes/:id/:rest{.+}', user);
  app.on(['POST', 'PUT'], ['/recipes', '/recipes/*'], writeLimit);
  return app
    .openapi(r.list, async (c) => {
      return c.json(await searchOwn(db(), { kind: 'library', userId: c.var.userId }, c.req.valid('query')), 200);
    })
    .openapi(r.create, async (c) => {
      const row = await recipes.createRecipe(db(), c.var.userId, c.req.valid('json'));
      return c.json(await recipes.present(db(), row, c.var.userId), 201);
    })
    .openapi(r.get, async (c) => {
      const row = await recipes.getRecipeForReading(db(), c.req.valid('param').id, c.var.viewerId);
      return c.json(await recipes.present(db(), row, c.var.viewerId), 200);
    })
    .openapi(r.edit, async (c) => {
      const row = await recipes.editRecipe(db(), c.req.valid('param').id, c.var.userId, c.req.valid('json'));
      return c.json(await recipes.present(db(), row, c.var.userId), 200);
    })
    .openapi(r.remove, async (c) => {
      await recipes.deleteRecipe(db(), c.req.valid('param').id, c.var.userId);
      return c.body(null, 204);
    })
    .openapi(r.setVisibility, async (c) => {
      const { id } = c.req.valid('param');
      const row = await recipes.setVisibility(db(), id, c.var.userId, c.req.valid('json').visibility);
      return c.json(await recipes.present(db(), row, c.var.userId), 200);
    })
    .openapi(r.listVersions, async (c) =>
      c.json((await recipes.listHistory(db(), c.req.valid('param').id, c.var.userId)).map(versionSummaryView), 200),
    )
    .openapi(r.getVersion, async (c) => {
      const { id, version } = c.req.valid('param');
      return c.json(versionView(await recipes.getVersion(db(), id, c.var.userId, version)), 200);
    })
    .openapi(r.verify, async (c) => {
      const row = await recipes.verifyRecipe(db(), c.req.valid('param').id, c.var.userId);
      return c.json(await recipes.present(db(), row, c.var.userId), 200);
    })
    .openapi(r.restore, async (c) => {
      const { id, version } = c.req.valid('param');
      const { currentVersion } = c.req.valid('json');
      const row = await recipes.restoreVersion(db(), id, c.var.userId, version, currentVersion);
      return c.json(await recipes.present(db(), row, c.var.userId), 200);
    })
    .openapi(r.adapt, async (c) => {
      const row = await recipes.adaptRecipe(db(), c.req.valid('param').id, c.var.userId);
      return c.json(await recipes.present(db(), row, c.var.userId), 201);
    });
}
