// Which routes an API token may call, and with which scope. The list is the whole rule: a route that is not
// here is closed to tokens, and route-policy.test.ts fails until a new route is listed (as a scope, or as
// SESSION_ONLY on purpose). Scopes never imply each other. Left to the session on purpose: admin, account and
// auth, tokens, households, calendar, imports (an outbound fetch, no lower bucket yet), deleting a recipe, reports,
// follows and blocks (the social graph), view counting, other cooks' pages, onboarding and every profile or
// preference write. Keys are `METHOD path` as the API declares them, without the /api prefix.
import type { ApiTokenScope } from '@tanoor/core/tokens';
import { Hono } from 'hono';

export const SESSION_ONLY = 'SESSION_ONLY';
/** A route that needs a valid token but no scope itself: the MCP endpoint, whose tools each call a scoped route. */
export const ANY_TOKEN = 'ANY_TOKEN';
export type RoutePolicy = ApiTokenScope | typeof SESSION_ONLY | typeof ANY_TOKEN;

export const ROUTE_POLICY: Readonly<Record<string, RoutePolicy>> = {
  'GET /admin/api-tokens': 'SESSION_ONLY',
  'DELETE /admin/api-tokens/:id': 'SESSION_ONLY',
  'GET /admin/backup': 'SESSION_ONLY',
  'GET /admin/comments': 'SESSION_ONLY',
  'POST /admin/comments/:id/dismiss': 'SESSION_ONLY',
  'PUT /admin/comments/:id/hidden': 'SESSION_ONLY',
  'GET /admin/instance': 'SESSION_ONLY',
  'PATCH /admin/instance': 'SESSION_ONLY',
  'POST /admin/instance/onboard': 'SESSION_ONLY',
  'GET /admin/invites': 'SESSION_ONLY',
  'POST /admin/invites': 'SESSION_ONLY',
  'DELETE /admin/invites/:id': 'SESSION_ONLY',
  'GET /admin/moderation': 'SESSION_ONLY',
  'DELETE /admin/recipes/:id': 'SESSION_ONLY',
  'POST /admin/recipes/:id/dismiss': 'SESSION_ONLY',
  'PUT /admin/recipes/:id/hidden': 'SESSION_ONLY',
  'POST /admin/restore': 'SESSION_ONLY',
  'GET /admin/reviews': 'SESSION_ONLY',
  'DELETE /admin/reviews/:id': 'SESSION_ONLY',
  'POST /admin/reviews/:id/dismiss': 'SESSION_ONLY',
  'PUT /admin/reviews/:id/hidden': 'SESSION_ONLY',
  'GET /admin/usage': 'SESSION_ONLY',
  'GET /api-tokens': 'SESSION_ONLY',
  'POST /api-tokens': 'SESSION_ONLY',
  'DELETE /api-tokens/:id': 'SESSION_ONLY',
  'GET /calendar-connections': 'SESSION_ONLY',
  'POST /calendar-connections/app-passwords': 'SESSION_ONLY',
  'DELETE /calendar-connections/app-passwords/:id': 'SESSION_ONLY',
  'POST /calendar-connections/feed': 'SESSION_ONLY',
  'DELETE /calendar-connections/feed': 'SESSION_ONLY',
  'PUT /calendar-connections/time-zone': 'SESSION_ONLY',
  'GET /categories': 'library:read',
  'POST /categories': 'library:write',
  'PATCH /categories/:id': 'library:write',
  'DELETE /categories/:id': 'library:write',
  'GET /collections': 'library:read',
  'POST /collections': 'library:write',
  'GET /collections/:id': 'library:read',
  'PATCH /collections/:id': 'library:write',
  'DELETE /collections/:id': 'library:write',
  'GET /collections/:id/recipes': 'library:read',
  'PUT /collections/:id/recipes/:recipeId': 'library:write',
  'DELETE /collections/:id/recipes/:recipeId': 'library:write',
  'DELETE /engagement/comments/:id': 'recipes:write',
  'POST /engagement/comments/:id/report': 'SESSION_ONLY',
  'PUT /engagement/comments/:id/vote': 'recipes:write',
  'GET /engagement/recipes/:id': 'recipes:read',
  'POST /engagement/recipes/:id/comments': 'recipes:write',
  'PUT /engagement/recipes/:id/review': 'recipes:write',
  'DELETE /engagement/recipes/:id/review': 'recipes:write',
  'PUT /engagement/recipes/:id/vote': 'recipes:write',
  'POST /engagement/reviews/:id/report': 'SESSION_ONLY',
  'GET /explore': 'recipes:read',
  'GET /grants/:resourceType/:resourceId': 'SESSION_ONLY',
  'GET /health': 'SESSION_ONLY',
  'POST /household-invites/accept': 'SESSION_ONLY',
  'GET /households': 'SESSION_ONLY',
  'POST /households': 'SESSION_ONLY',
  'GET /households/:id': 'SESSION_ONLY',
  'PATCH /households/:id': 'SESSION_ONLY',
  'DELETE /households/:id': 'SESSION_ONLY',
  'PUT /households/:id/grants/:resourceType/:resourceId': 'SESSION_ONLY',
  'DELETE /households/:id/grants/:resourceType/:resourceId': 'SESSION_ONLY',
  'GET /households/:id/invites': 'SESSION_ONLY',
  'POST /households/:id/invites': 'SESSION_ONLY',
  'DELETE /households/:id/invites/:inviteId': 'SESSION_ONLY',
  'PATCH /households/:id/members/:userId': 'SESSION_ONLY',
  'DELETE /households/:id/members/:userId': 'SESSION_ONLY',
  'GET /households/:id/shared': 'SESSION_ONLY',
  'GET /imports': 'SESSION_ONLY',
  'POST /imports': 'SESSION_ONLY',
  'GET /imports/:id': 'SESSION_ONLY',
  'GET /instance': 'SESSION_ONLY',
  'GET /lineage/recipes/:id': 'recipes:read',
  'GET /mcp': 'ANY_TOKEN',
  'POST /mcp': 'ANY_TOKEN',
  'GET /me/explore-show': 'profile:read',
  'PUT /me/explore-show': 'SESSION_ONLY',
  'GET /me/export': 'SESSION_ONLY',
  'POST /me/import': 'SESSION_ONLY',
  'GET /me/onboarding': 'SESSION_ONLY',
  'PUT /me/onboarding': 'SESSION_ONLY',
  'GET /me/preferences': 'profile:read',
  'PUT /me/preferences': 'SESSION_ONLY',
  'GET /me/profile': 'profile:read',
  'PATCH /me/profile': 'SESSION_ONLY',
  'GET /meal-plan': 'planner:read',
  'POST /meal-plan/entries': 'planner:write',
  'PATCH /meal-plan/entries/:id': 'planner:write',
  'DELETE /meal-plan/entries/:id': 'planner:write',
  'GET /meal-plan/settings': 'planner:read',
  'PUT /meal-plan/settings': 'planner:write',
  'POST /media': 'recipes:write',
  'GET /media/:id': 'recipes:write',
  'GET /media/:id/:variant': 'recipes:read',
  'GET /openapi.json': 'SESSION_ONLY',
  'PUT /pantry': 'planner:write',
  'GET /profiles/:handle': 'SESSION_ONLY',
  'GET /profiles/:handle/recipes': 'recipes:read',
  'GET /ready': 'SESSION_ONLY',
  'GET /recipes': 'recipes:read',
  'POST /recipes': 'recipes:write',
  'GET /recipes/:id': 'recipes:read',
  'PUT /recipes/:id': 'recipes:write',
  'DELETE /recipes/:id': 'SESSION_ONLY',
  'POST /recipes/:id/adaptations': 'recipes:write',
  'GET /recipes/:id/cooking-note': 'library:read',
  'PUT /recipes/:id/cooking-note': 'library:write',
  'PUT /recipes/:id/favourite': 'library:write',
  'DELETE /recipes/:id/favourite': 'library:write',
  'PUT /recipes/:id/labels': 'library:write',
  'GET /recipes/:id/organisation': 'library:read',
  'POST /recipes/:id/report': 'SESSION_ONLY',
  'POST /recipes/:id/verify': 'recipes:write',
  'GET /recipes/:id/versions': 'recipes:read',
  'GET /recipes/:id/versions/:version': 'recipes:read',
  'POST /recipes/:id/versions/:version/restore': 'recipes:write',
  'PUT /recipes/:id/visibility': 'recipes:write',
  'GET /shopping-lists': 'planner:read',
  'POST /shopping-lists': 'planner:write',
  'GET /shopping-lists/:id': 'planner:read',
  'PATCH /shopping-lists/:id': 'planner:write',
  'DELETE /shopping-lists/:id': 'planner:write',
  'POST /shopping-lists/:id/items': 'planner:write',
  'PATCH /shopping-lists/:id/items/:itemId': 'planner:write',
  'DELETE /shopping-lists/:id/items/:itemId': 'planner:write',
  'POST /shopping-lists/from-plan': 'planner:write',
  'GET /social': 'SESSION_ONLY',
  'POST /social/blocks': 'SESSION_ONLY',
  'DELETE /social/blocks/:id': 'SESSION_ONLY',
  'POST /social/follows': 'SESSION_ONLY',
  'DELETE /social/follows/:handle': 'SESSION_ONLY',
  'GET /tags': 'library:read',
  'POST /tags': 'library:write',
  'PATCH /tags/:id': 'library:write',
  'DELETE /tags/:id': 'library:write',
  'POST /views/recipes/:id': 'SESSION_ONLY',
};

/** Finds the route that answers a request: its `METHOD path` key as ROUTE_POLICY writes it, or undefined. */
export type RouteLookup = (method: string, path: string) => Promise<string | undefined>;

/**
 * Builds the lookup from the API's own routes, with the same router the API uses, so the route found is the
 * one that would answer. Wildcards and `use` entries are middleware, not endpoints, and are left out.
 */
export function routeLookup(routes: readonly { method: string; path: string }[]): RouteLookup {
  const router = new Hono();
  for (const r of routes) {
    if (r.method === 'ALL' || r.path.includes('*')) continue;
    router.on(r.method, r.path, (c) => c.text(`${r.method} ${r.path}`));
  }
  return async (method: string, path: string): Promise<string | undefined> => {
    const res = await router.request(`http://tanoor.local${path}`, { method });
    return res.status === 200 ? await res.text() : undefined;
  };
}
