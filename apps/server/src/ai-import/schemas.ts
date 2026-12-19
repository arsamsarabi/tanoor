import { z } from '@hono/zod-openapi';
import { SOURCE_URL_MAX } from '@tanoor/core/import';
import { MAX_TEXT_CHARS } from './source';

export const AiImportInput = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('text'), text: z.string().trim().min(1).max(MAX_TEXT_CHARS) }).strict(),
    z.object({ kind: z.literal('link'), url: z.string().trim().min(1).max(SOURCE_URL_MAX) }).strict(),
  ])
  .openapi('AiImportInput');

export const AiPhotoForm = z.object({
  file: z.instanceof(File).openapi({ type: 'string', format: 'binary', description: 'JPEG, PNG, WebP or AVIF' }),
});

export const AiImportResult = z.object({ recipeId: z.uuid(), recipeName: z.string() }).openapi('AiImportResult');
