// REST routes for categories, tags, collections and favourites. All need an account; each acts on the caller's own rows.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { RecipeId } from '@/recipes/schemas';
import { LibraryQuery, RecipeSummaryPage, searchOwn } from '@/search';
import {
  Category,
  Collection,
  CollectionDetail,
  CollectionRecipeParams,
  Id,
  LabelsInput,
  NameInput,
  Organisation,
  Tag,
} from './schemas';
import * as org from './service';

const signedIn = { 401: errors[401], 403: errors[403] } as const;

interface Names {
  kind: org.Kind;
  path: string;
  tag: string;
  noun: string;
  schema: typeof Category;
}
const NAMES: readonly Names[] = [
  { kind: 'categories', path: '/categories', tag: 'Categories', noun: 'category', schema: Category },
  { kind: 'tags', path: '/tags', tag: 'Tags', noun: 'tag', schema: Tag },
  { kind: 'collections', path: '/collections', tag: 'Collections', noun: 'collection', schema: Collection },
];
const cap = (s: string): string => s[0]?.toUpperCase() + s.slice(1);

/** The four routes a per-user name list has: list, create, rename, delete. */
function mountNamed(app: OpenAPIHono<UserVars>, n: Names, db: () => Db): void {
  const tags = [n.tag];
  const id = cap(n.noun);
  app.openapi(
    createRoute({
      method: 'get',
      path: n.path,
      operationId: `list${id === 'Category' ? 'Categories' : `${id}s`}`,
      tags,
      summary: `Your ${n.kind}, A to Z, with how many recipes each holds`,
      responses: { 200: jsonContent(z.array(n.schema), `Your ${n.kind}`), ...signedIn },
    }),
    async (c) => c.json(await org.listNamed(db(), n.kind, c.var.userId), 200),
  );
  app.openapi(
    createRoute({
      method: 'post',
      path: n.path,
      operationId: `create${id}`,
      tags,
      summary: `Add a ${n.noun} (names are unique to you, ignoring case; up to 100)`,
      request: jsonBody(NameInput),
      responses: {
        201: jsonContent(n.schema, `The new ${n.noun}`),
        400: errors[400],
        ...signedIn,
        409: errors[409],
        413: errors[413],
      },
    }),
    async (c) => c.json(await org.createNamed(db(), n.kind, c.var.userId, c.req.valid('json').name), 201),
  );
  app.openapi(
    createRoute({
      method: 'patch',
      path: `${n.path}/{id}`,
      operationId: `rename${id}`,
      tags,
      summary: `Rename your ${n.noun}`,
      request: { params: Id, ...jsonBody(NameInput) },
      responses: {
        200: jsonContent(n.schema, `The ${n.noun}`),
        400: errors[400],
        ...signedIn,
        404: errors[404],
        409: errors[409],
        413: errors[413],
      },
    }),
    async (c) =>
      c.json(await org.renameNamed(db(), n.kind, c.var.userId, c.req.valid('param').id, c.req.valid('json').name), 200),
  );
  app.openapi(
    createRoute({
      method: 'delete',
      path: `${n.path}/{id}`,
      operationId: `delete${id}`,
      tags,
      summary: `Delete your ${n.noun}; its recipes stay`,
      request: { params: Id },
      responses: { 204: { description: 'Deleted' }, 400: errors[400], ...signedIn, 404: errors[404] },
    }),
    async (c) => {
      await org.deleteNamed(db(), n.kind, c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    },
  );
}

const r = {
  collection: createRoute({
    method: 'get',
    path: '/collections/{id}',
    operationId: 'getCollection',
    tags: ['Collections'],
    summary: 'Your collection, or one shared with your household',
    request: { params: Id },
    responses: {
      200: jsonContent(CollectionDetail, 'The collection'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
    },
  }),
  collectionRecipes: createRoute({
    method: 'get',
    path: '/collections/{id}/recipes',
    operationId: 'listCollectionRecipes',
    tags: ['Collections'],
    summary: 'The recipes you may see in your collection or a shared one, filtered like the library',
    request: { params: Id, query: LibraryQuery },
    responses: {
      200: jsonContent(RecipeSummaryPage, 'A page of recipes'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
    },
  }),
  addToCollection: createRoute({
    method: 'put',
    path: '/collections/{id}/recipes/{recipeId}',
    operationId: 'addRecipeToCollection',
    tags: ['Collections'],
    summary: 'Save a recipe you can read to a collection you may change. A link, not a copy: no adaptation is made.',
    request: { params: CollectionRecipeParams },
    responses: { 204: { description: 'Saved' }, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  removeFromCollection: createRoute({
    method: 'delete',
    path: '/collections/{id}/recipes/{recipeId}',
    operationId: 'removeRecipeFromCollection',
    tags: ['Collections'],
    summary: 'Take a recipe out of a collection you may change',
    request: { params: CollectionRecipeParams },
    responses: { 204: { description: 'Removed' }, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  organisation: createRoute({
    method: 'get',
    path: '/recipes/{id}/organisation',
    operationId: 'getRecipeOrganisation',
    tags: ['Recipes'],
    summary: 'How you have filed a recipe you can read: category and tags (owner only), your collections, favourite',
    request: { params: RecipeId },
    responses: { 200: jsonContent(Organisation, 'Your filing'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  labels: createRoute({
    method: 'put',
    path: '/recipes/{id}/labels',
    operationId: 'setRecipeLabels',
    tags: ['Recipes'],
    summary: 'Set your recipe category and tags. Writes no version.',
    request: { params: RecipeId, ...jsonBody(LabelsInput) },
    responses: {
      200: jsonContent(Organisation, 'Your filing'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      413: errors[413],
    },
  }),
  favourite: createRoute({
    method: 'put',
    path: '/recipes/{id}/favourite',
    operationId: 'favouriteRecipe',
    tags: ['Recipes'],
    summary: 'Favourite a recipe you can read',
    request: { params: RecipeId },
    responses: { 204: { description: 'Favourited' }, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  unfavourite: createRoute({
    method: 'delete',
    path: '/recipes/{id}/favourite',
    operationId: 'unfavouriteRecipe',
    tags: ['Recipes'],
    summary: 'Remove your favourite',
    request: { params: RecipeId },
    responses: { 204: { description: 'Removed' }, 400: errors[400], ...signedIn },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function organisationApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const db = (): Db => {
    if (!deps) throw new Error('organisation routes ran without a database');
    return deps.db;
  };
  const app = newApi<UserVars>();
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  for (const path of ['/categories', '/categories/*', '/tags', '/tags/*', '/collections', '/collections/*'])
    app.use(path, user);
  app.use('/recipes/:id/organisation', user);
  app.use('/recipes/:id/labels', user);
  app.use('/recipes/:id/favourite', user);
  app.on(
    ['POST', 'PUT', 'PATCH'],
    ['/categories', '/categories/*', '/tags', '/tags/*', '/collections', '/collections/*', '/recipes/:id/labels'],
    writeLimit,
  );

  for (const n of NAMES) mountNamed(app, n, db);
  return app
    .openapi(r.collection, async (c) => {
      const found = await org.getCollection(db(), c.var.userId, c.req.valid('param').id);
      const permissionType = await org.collectionPermission(db(), c.var.userId, found);
      const { ownerUserId, ...row } = found;
      return c.json({ ...row, isOwner: ownerUserId === c.var.userId, permissionType }, 200);
    })
    .openapi(r.collectionRecipes, async (c) => {
      const { id } = c.req.valid('param');
      await org.getCollection(db(), c.var.userId, id);
      return c.json(
        await searchOwn(db(), { kind: 'collection', userId: c.var.userId, collectionId: id }, c.req.valid('query')),
        200,
      );
    })
    .openapi(r.addToCollection, async (c) => {
      const { id, recipeId } = c.req.valid('param');
      await org.addToCollection(db(), c.var.userId, id, recipeId);
      return c.body(null, 204);
    })
    .openapi(r.removeFromCollection, async (c) => {
      const { id, recipeId } = c.req.valid('param');
      await org.removeFromCollection(db(), c.var.userId, id, recipeId);
      return c.body(null, 204);
    })
    .openapi(r.organisation, async (c) =>
      c.json(await org.getOrganisation(db(), c.req.valid('param').id, c.var.userId), 200),
    )
    .openapi(r.labels, async (c) =>
      c.json(await org.setLabels(db(), c.req.valid('param').id, c.var.userId, c.req.valid('json')), 200),
    )
    .openapi(r.favourite, async (c) => {
      await org.setFavourite(db(), c.var.userId, c.req.valid('param').id, true);
      return c.body(null, 204);
    })
    .openapi(r.unfavourite, async (c) => {
      await org.setFavourite(db(), c.var.userId, c.req.valid('param').id, false);
      return c.body(null, 204);
    });
}
