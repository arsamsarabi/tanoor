// GET /lineage/recipes/{id}: a recipe's adaptation family tree. Mounted outside /recipes/{id}/..., which
// requires sign-in, so a signed-out visitor can browse the tree of a Public recipe.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, optionalUser, type ViewerVars } from '@/auth';
import { errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { RecipeId } from '@/recipes/schemas';
import { Family } from './schemas';
import { familyTree } from './service';

const get = createRoute({
  method: 'get',
  path: '/lineage/recipes/{id}',
  operationId: 'getFamilyTree',
  tags: ['Recipes'],
  summary:
    "A recipe's adaptation family tree: the recipes it is based on and its adaptations, only those you may see. 404 when you may not read the recipe itself.",
  request: { params: RecipeId },
  responses: { 200: jsonContent(Family, 'The family tree'), 404: errors[404] },
});

export function lineageApi(deps?: { db: Db; auth: Auth; requireEmailVerification: boolean }): OpenAPIHono<ViewerVars> {
  const db = (): Db => {
    if (!deps) throw new Error('lineage routes ran without a database');
    return deps.db;
  };
  const app = newApi<ViewerVars>();
  app.use(
    '/lineage/recipes/:id',
    optionalUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }),
  );
  return app.openapi(get, async (c) => c.json(await familyTree(db(), c.req.valid('param').id, c.var.viewerId), 200));
}
