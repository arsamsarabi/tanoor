// GET /me/cookbook: the caller's pick of recipes (or a collection, or their whole library) as a styled PDF.
// The recipes are read with the caller's own rights; the owner is never taken from the request.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { MediaStorage } from '@tanoor/media';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { createLimiter } from '@/export';
import { ApiError, errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createCookbook, MAX_RECIPES } from './cookbook-service';

const tags: string[] = ['Account'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
export const COOKBOOKS_PER_MINUTE = 10;
/** Rendering holds the CPU for a moment; this many at once is plenty for a household-sized server. */
export const MAX_AT_ONCE = 2;
export const TOO_MANY = 'You made a cookbook a moment ago. Try again in a minute.';
export const BUSY = 'The server is busy making other cookbooks. Try again in a minute.';

const flag = z
  .enum(['true', 'false'])
  .default('true')
  .transform((v): boolean => v === 'true');

export const CookbookQuery = z
  .object({
    recipe: z
      .preprocess((v) => (v === undefined ? [] : [v].flat()), z.array(z.uuid()).max(MAX_RECIPES))
      .openapi({
        type: 'array',
        items: { type: 'string', format: 'uuid' },
        description: 'A recipe to include; repeat for several.',
      }),
    collection: z.uuid().optional().openapi({ description: 'Include every recipe you may see in this collection.' }),
    title: z.string().trim().min(1).max(100).default('Cookbook'),
    photos: flag.openapi({
      type: 'string',
      enum: ['true', 'false'],
      description: "Include each recipe's cover photo (default true).",
    }),
    notes: flag.openapi({
      type: 'string',
      enum: ['true', 'false'],
      description: "Include the recipe's notes and your cooking note (default true).",
    }),
    size: z.enum(['A4', 'LETTER']).default('A4'),
  })
  .strict()
  .refine((q) => !(q.recipe.length && q.collection), { message: 'Give recipes or a collection, not both.' });

const r = createRoute({
  method: 'get',
  path: '/me/cookbook',
  operationId: 'exportCookbookPdf',
  tags,
  summary:
    'A styled PDF cookbook: the recipes you list, a collection, or with neither your whole library. Only recipes you may read go in; others are left out.',
  request: { query: CookbookQuery },
  responses: {
    200: {
      description: 'The PDF',
      content: { 'application/pdf': { schema: z.string().openapi({ format: 'binary' }) } },
    },
    400: errors[400],
    ...signedIn,
    404: errors[404],
    429: jsonContent(ApiError, 'Too many cookbooks, or the server is busy'),
  },
});

/** Without `deps` (the OpenAPI dump) the route is described but never runs. */
export function cookbookApi(deps?: {
  db: Db;
  auth: Auth;
  storage: MediaStorage;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/me/cookbook', requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
  const allow = createLimiter(COOKBOOKS_PER_MINUTE);
  let running = 0;
  return app.openapi(r, async (c) => {
    if (!deps) throw new Error('cookbook route ran without a database');
    if (!allow(c.var.userId)) return c.json({ error: TOO_MANY }, 429);
    if (running >= MAX_AT_ONCE) return c.json({ error: BUSY }, 429);
    const q = c.req.valid('query');
    running++;
    try {
      const { filename, pdf } = await createCookbook(deps, c.var.userId, {
        source: q.collection
          ? { kind: 'collection', collectionId: q.collection }
          : q.recipe.length
            ? { kind: 'recipes', ids: q.recipe }
            : { kind: 'library' },
        title: q.title,
        photos: q.photos,
        notes: q.notes,
        pageSize: q.size,
      });
      return c.body(pdf as Uint8Array<ArrayBuffer>, 200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      });
    } finally {
      running--;
    }
  });
}
