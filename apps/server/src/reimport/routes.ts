// The signed-in user imports their own export. Session only: everything is written as the session user.
// The body is the archive itself; `application/gzip` is not a CORS-simple type, so another site can't send it.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { createLimiter } from '@/export';
import { ApiError, errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createImporter, type ImportDeps, type Importer } from './import-service';
import { ImportQuery, ImportResult } from './schemas';

const tags: string[] = ['Account'];
export const IMPORTS_PER_MINUTE = 5;
export const TOO_MANY = 'You imported a moment ago. Try again in a minute.';
const GZIP = new Set(['application/gzip', 'application/x-gzip']);

const r = createRoute({
  method: 'post',
  path: '/me/import',
  operationId: 'importMyExport',
  tags,
  summary: 'Import a Tanoor export: your recipes, photos and shopping lists',
  request: {
    query: ImportQuery,
    body: { required: true, content: { 'application/gzip': { schema: z.string().openapi({ format: 'binary' }) } } },
  },
  responses: {
    200: jsonContent(ImportResult, 'What was added, updated and skipped'),
    400: errors[400],
    401: errors[401],
    403: errors[403],
    409: errors[409],
    429: jsonContent(ApiError, 'Too many imports'),
  },
});

/** Without `deps` (the OpenAPI dump) the route is described but never runs. */
export function reimportApi(
  deps?: ImportDeps & { auth: Auth; requireEmailVerification: boolean },
): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/me/import', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  const allow = createLimiter(IMPORTS_PER_MINUTE);
  let importer: Importer | undefined;
  return app.openapi(r, async (c) => {
    if (!deps) throw new Error('import route ran without a database');
    const type = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
    if (!GZIP.has(type)) return c.json({ error: 'Send the export as application/gzip.' }, 400);
    if (!allow(c.var.userId)) return c.json({ error: TOO_MANY }, 429);
    importer ??= createImporter(deps);
    // A large library takes longer than the server's idle timeout, and no byte moves meanwhile.
    // shortcut: the import runs inside the request; make it a job if browsers start giving up on it.
    (c.env as { timeout?: (req: Request, seconds: number) => void } | undefined)?.timeout?.(c.req.raw, 0);
    const length = c.req.header('content-length');
    const result = await importer.run(
      c.req.raw.body,
      length && Number.isFinite(Number(length)) ? Number(length) : null,
      c.var.userId,
      c.req.valid('query').updateChanged === 'true',
    );
    return c.json(result, 200);
  });
}
