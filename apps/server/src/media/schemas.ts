// Media request and response schemas.
import { z } from '@hono/zod-openapi';
import { MEDIA_STATES, VARIANT_KINDS } from '@tanoor/core/media';

/** Uploads over this answer 413 before they are read. A cropped phone photo is usually under 3 MB. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const MediaId = z.object({ id: z.uuid() });
export const VariantParams = z.object({
  id: z.uuid(),
  variant: z.enum(VARIANT_KINDS as unknown as readonly [string, ...string[]]),
});

export const UploadForm = z.object({
  file: z.instanceof(File).openapi({ type: 'string', format: 'binary', description: 'JPEG, PNG, WebP or AVIF' }),
});

export const MediaAsset = z
  .object({
    id: z.uuid(),
    state: z.enum(MEDIA_STATES),
    width: z.number().int(),
    height: z.number().int(),
    /** Why processing failed; null unless `state` is failed. */
    failure: z.string().nullable(),
  })
  .openapi('MediaAsset');
