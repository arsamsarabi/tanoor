// REST routes for shopping lists and their items. All need an account; who may do what is in the service.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { fromPlan } from './from-plan';
import {
  Expiring,
  ExpiringQuery,
  ItemParams,
  ListId,
  ShoppingFromPlan,
  ShoppingFromPlanInput,
  ShoppingItem,
  ShoppingItemInput,
  ShoppingItemPatch,
  ShoppingList,
  ShoppingListInput,
  ShoppingListSummary,
} from './schemas';
import * as shopping from './service';

const tags = ['Shopping lists'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const oneList = { 400: errors[400], ...signedIn, 404: errors[404] } as const;

const r = {
  pantry: createRoute({
    method: 'put',
    path: '/pantry',
    operationId: 'ensurePantry',
    tags,
    summary: 'Your pantry, made if you have none',
    responses: { 200: jsonContent(ShoppingList, 'Your pantry'), ...signedIn },
  }),
  expiring: createRoute({
    method: 'get',
    path: '/pantry/expiring',
    operationId: 'listExpiringPantryItems',
    tags,
    summary: 'Items in every pantry you may view that are past their date or expire within your reminder lead time',
    request: { query: ExpiringQuery },
    responses: { 200: jsonContent(Expiring, 'The items, earliest first'), 400: errors[400], ...signedIn },
  }),
  lists: createRoute({
    method: 'get',
    path: '/shopping-lists',
    operationId: 'listShoppingLists',
    tags,
    summary: 'Your shopping lists, A to Z, with how many items are left to buy',
    responses: { 200: jsonContent(z.array(ShoppingListSummary), 'Your lists'), ...signedIn },
  }),
  create: createRoute({
    method: 'post',
    path: '/shopping-lists',
    operationId: 'createShoppingList',
    tags,
    summary: 'Start a shopping list (up to 50)',
    request: jsonBody(ShoppingListInput),
    responses: {
      201: jsonContent(ShoppingList, 'The new list'),
      400: errors[400],
      ...signedIn,
      413: errors[413],
    },
  }),
  fromPlan: createRoute({
    method: 'post',
    path: '/shopping-lists/from-plan',
    operationId: 'createShoppingListFromPlan',
    tags,
    summary: 'A new shopping list from the meals on your plan (at most 62 days)',
    request: jsonBody(ShoppingFromPlanInput),
    responses: {
      201: jsonContent(ShoppingFromPlan, 'What was made, and what was left off it'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      413: errors[413],
    },
  }),
  get: createRoute({
    method: 'get',
    path: '/shopping-lists/{id}',
    operationId: 'getShoppingList',
    tags,
    summary: 'A shopping list with its items, in the order they were added',
    request: { params: ListId },
    responses: { 200: jsonContent(ShoppingList, 'The list'), ...oneList },
  }),
  rename: createRoute({
    method: 'patch',
    path: '/shopping-lists/{id}',
    operationId: 'renameShoppingList',
    tags,
    summary: 'Rename a shopping list',
    request: { params: ListId, ...jsonBody(ShoppingListInput) },
    responses: { 200: jsonContent(ShoppingList, 'The list'), ...oneList, 413: errors[413] },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/shopping-lists/{id}',
    operationId: 'deleteShoppingList',
    tags,
    summary: 'Delete a shopping list and its items',
    request: { params: ListId },
    responses: { 204: { description: 'Deleted' }, ...oneList },
  }),
  addItem: createRoute({
    method: 'post',
    path: '/shopping-lists/{id}/items',
    operationId: 'addShoppingItem',
    tags,
    summary: 'Add an item (up to 500 on a list)',
    request: { params: ListId, ...jsonBody(ShoppingItemInput) },
    responses: { 201: jsonContent(ShoppingItem, 'The new item'), ...oneList, 413: errors[413] },
  }),
  changeItem: createRoute({
    method: 'patch',
    path: '/shopping-lists/{id}/items/{itemId}',
    operationId: 'changeShoppingItem',
    tags,
    summary: 'Change an item: tick it off, or change its name or amount',
    request: { params: ItemParams, ...jsonBody(ShoppingItemPatch) },
    responses: { 200: jsonContent(ShoppingItem, 'The item'), ...oneList, 413: errors[413] },
  }),
  removeItem: createRoute({
    method: 'delete',
    path: '/shopping-lists/{id}/items/{itemId}',
    operationId: 'removeShoppingItem',
    tags,
    summary: 'Remove an item',
    request: { params: ItemParams },
    responses: { 204: { description: 'Removed' }, ...oneList },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function shoppingApi(deps?: { db: Db; auth: Auth; requireEmailVerification: boolean }): OpenAPIHono<UserVars> {
  const db = (): Db => {
    if (!deps) throw new Error('shopping routes ran without a database');
    return deps.db;
  };
  const app = newApi<UserVars>();
  const paths = ['/shopping-lists', '/shopping-lists/*', '/pantry', '/pantry/expiring'];
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  for (const path of paths) app.use(path, user);
  app.on(['POST', 'PATCH', 'PUT'], paths, writeLimit);

  return app
    .openapi(r.pantry, async (c) => c.json(await shopping.ensurePantry(db(), c.var.userId), 200))
    .openapi(r.expiring, async (c) =>
      c.json(await shopping.expiringItems(db(), c.var.userId, c.req.valid('query').today), 200),
    )
    .openapi(r.lists, async (c) => c.json(await shopping.listLists(db(), c.var.userId), 200))
    .openapi(r.create, async (c) =>
      c.json(await shopping.createList(db(), c.var.userId, c.req.valid('json').name), 201),
    )
    .openapi(r.fromPlan, async (c) => c.json(await fromPlan(db(), c.var.userId, c.req.valid('json')), 201))
    .openapi(r.get, async (c) => c.json(await shopping.getList(db(), c.var.userId, c.req.valid('param').id), 200))
    .openapi(r.rename, async (c) =>
      c.json(await shopping.renameList(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json').name), 200),
    )
    .openapi(r.remove, async (c) => {
      await shopping.deleteList(db(), c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.addItem, async (c) =>
      c.json(await shopping.addItem(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json')), 201),
    )
    .openapi(r.changeItem, async (c) => {
      const { id, itemId } = c.req.valid('param');
      return c.json(await shopping.changeItem(db(), c.var.userId, id, itemId, c.req.valid('json')), 200);
    })
    .openapi(r.removeItem, async (c) => {
      const { id, itemId } = c.req.valid('param');
      await shopping.removeItem(db(), c.var.userId, id, itemId);
      return c.body(null, 204);
    });
}
