import { z } from '@hono/zod-openapi';
import { IMPORT_FAILURES, IMPORT_STATES, SOURCE_URL_MAX } from '@tanoor/core/import';

export const ImportInput = z
  .object({ url: z.string().trim().min(1).max(SOURCE_URL_MAX) })
  .strict()
  .openapi('ImportInput');

export const RecipeImport = z
  .object({
    id: z.uuid(),
    url: z.string(),
    state: z.enum(IMPORT_STATES),
    failure: z.enum(IMPORT_FAILURES).nullable(),
    /** The draft it made; null until ready, and once that recipe is deleted. */
    recipeId: z.uuid().nullable(),
    recipeName: z.string().nullable(),
    dateCreated: z.string().datetime(),
  })
  .openapi('RecipeImport');

export const ImportId = z.object({ id: z.uuid() });
