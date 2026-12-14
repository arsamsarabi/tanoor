// REST routes for the meal plan. All need an account; who may do what is in the service.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import {
  EntryId,
  EntryVersion,
  MealEntry,
  MealEntryInput,
  MealEntryPatch,
  MealRange,
  MealSettings,
  MealSettingsInput,
} from './schemas';
import * as plan from './service';

const tags = ['Meal plan'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const write = { 400: errors[400], ...signedIn, 404: errors[404], 409: errors[409] } as const;

const r = {
  list: createRoute({
    method: 'get',
    path: '/meal-plan',
    operationId: 'listMeals',
    tags,
    summary: 'Your meals and your households’ meals between two days (at most 62)',
    request: { query: MealRange },
    responses: { 200: jsonContent(z.array(MealEntry), 'Meals, by day and time'), 400: errors[400], ...signedIn },
  }),
  add: createRoute({
    method: 'post',
    path: '/meal-plan/entries',
    operationId: 'addMeal',
    tags,
    summary: 'Plan a meal on your own plan or a household’s',
    request: jsonBody(MealEntryInput),
    responses: { 201: jsonContent(MealEntry, 'The meal'), ...write, 413: errors[413] },
  }),
  change: createRoute({
    method: 'patch',
    path: '/meal-plan/entries/{id}',
    operationId: 'changeMeal',
    tags,
    summary: 'Change or move a meal; send the version you read',
    request: { params: EntryId, ...jsonBody(MealEntryPatch) },
    responses: { 200: jsonContent(MealEntry, 'The meal'), ...write, 413: errors[413] },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/meal-plan/entries/{id}',
    operationId: 'removeMeal',
    tags,
    summary: 'Take a meal off the plan; send the version you read',
    request: { params: EntryId, query: EntryVersion },
    responses: { 204: { description: 'Removed' }, ...write },
  }),
  getSettings: createRoute({
    method: 'get',
    path: '/meal-plan/settings',
    operationId: 'getMealSettings',
    tags,
    summary: 'Your meals of the day, their times, and where a new meal goes',
    responses: { 200: jsonContent(MealSettings, 'Your settings'), ...signedIn },
  }),
  putSettings: createRoute({
    method: 'put',
    path: '/meal-plan/settings',
    operationId: 'saveMealSettings',
    tags,
    summary: 'Choose your meals of the day and their times',
    request: jsonBody(MealSettingsInput),
    responses: { 200: jsonContent(MealSettings, 'Your settings'), 400: errors[400], ...signedIn, 413: errors[413] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function mealPlanApi(deps?: { db: Db; auth: Auth; requireEmailVerification: boolean }): OpenAPIHono<UserVars> {
  const db = (): Db => {
    if (!deps) throw new Error('meal plan routes ran without a database');
    return deps.db;
  };
  const app = newApi<UserVars>();
  const paths = ['/meal-plan', '/meal-plan/*'];
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  for (const path of paths) app.use(path, user);
  app.on(['POST', 'PUT', 'PATCH', 'DELETE'], paths, writeLimit);

  return app
    .openapi(r.list, async (c) => {
      const { from, to } = c.req.valid('query');
      return c.json(await plan.listEntries(db(), c.var.userId, from, to), 200);
    })
    .openapi(r.add, async (c) => c.json(await plan.addEntry(db(), c.var.userId, c.req.valid('json')), 201))
    .openapi(r.change, async (c) =>
      c.json(await plan.changeEntry(db(), c.var.userId, c.req.valid('param').id, c.req.valid('json')), 200),
    )
    .openapi(r.remove, async (c) => {
      await plan.removeEntry(db(), c.var.userId, c.req.valid('param').id, c.req.valid('query').version);
      return c.body(null, 204);
    })
    .openapi(r.getSettings, async (c) => c.json(await plan.getSettings(db(), c.var.userId), 200))
    .openapi(r.putSettings, async (c) =>
      c.json(await plan.saveSettings(db(), c.var.userId, c.req.valid('json').slots), 200),
    );
}
