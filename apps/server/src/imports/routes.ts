// Recipe imports: ask for one, and see how your own are going.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { ApiError, errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import { ImportId, ImportInput, RecipeImport } from './schemas';
import { type EnqueueImport, getImport, importView, listImports, requestImport } from './service';

const tags: string[] = ['Imports'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
/** Each import makes the server fetch a page, so an account gets this many a minute. */
export const IMPORTS_PER_MINUTE = 10;

const r = {
  create: createRoute({
    method: 'post',
    path: '/imports',
    operationId: 'createImport',
    tags,
    summary: 'Import a recipe from a web page or a YouTube video into a Private draft',
    request: jsonBody(ImportInput),
    responses: {
      202: jsonContent(RecipeImport, 'The import; poll it until ready or failed'),
      400: errors[400],
      ...signedIn,
      413: errors[413],
      429: jsonContent(ApiError, 'Too many imports'),
    },
  }),
  list: createRoute({
    method: 'get',
    path: '/imports',
    operationId: 'listImports',
    tags,
    summary: 'Your latest imports, newest first',
    responses: { 200: jsonContent(z.array(RecipeImport), 'Imports'), ...signedIn },
  }),
  get: createRoute({
    method: 'get',
    path: '/imports/{id}',
    operationId: 'getImport',
    tags,
    summary: 'One of your imports',
    request: { params: ImportId },
    responses: { 200: jsonContent(RecipeImport, 'The import'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function importsApi(deps?: {
  db: Db;
  auth: Auth;
  enqueueImport: EnqueueImport;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const need = (): NonNullable<typeof deps> => {
    if (!deps) throw new Error('import routes ran without a database');
    return deps;
  };
  const app = newApi<UserVars>();
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  app.use('/imports', user);
  app.use('/imports/:id', user);
  app.on('POST', '/imports', writeLimit);
  const limiter = createLimiter({ limit: IMPORTS_PER_MINUTE, windowMs: 60_000 });
  return app
    .openapi(r.create, async (c) => {
      const { db, enqueueImport } = need();
      if (!limiter.allow(c.var.userId)) {
        return c.json({ error: 'You have started several imports. Try again in a minute.' }, 429);
      }
      const row = await requestImport(db, enqueueImport, c.var.userId, c.req.valid('json').url);
      if (!row) return c.json({ error: 'Wait for your other imports to finish, then try again.' }, 429);
      return c.json(await importView(db, row), 202);
    })
    .openapi(r.list, async (c) => {
      const { db } = need();
      const rows = await listImports(db, c.var.userId);
      return c.json(await Promise.all(rows.map((x) => importView(db, x))), 200);
    })
    .openapi(r.get, async (c) => {
      const { db } = need();
      const row = await getImport(db, c.req.valid('param').id, c.var.userId);
      return c.json(await importView(db, row), 200);
    });
}
