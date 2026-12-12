// REST routes for photos: upload, poll the state, and read a variant.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { VariantKind } from '@tanoor/core/media';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { type Auth, optionalUser, requireUser, type UserVars, type ViewerVars } from '@/auth';
import { errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import * as media from './media-service';
import { MAX_UPLOAD_BYTES, MediaAsset, MediaId, UploadForm, VariantParams } from './schemas';

const tags: string[] = ['Media'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
export const TOO_BIG = `That photo is over ${MAX_UPLOAD_BYTES / 1024 / 1024} MB. Use a smaller one.`;

const r = {
  upload: createRoute({
    method: 'post',
    path: '/media',
    operationId: 'uploadMedia',
    tags,
    summary: 'Upload a photo; it is processed in the background',
    request: { body: { required: true, content: { 'multipart/form-data': { schema: UploadForm } } } },
    responses: {
      201: jsonContent(MediaAsset, 'The photo, pending until its variants are made'),
      400: errors[400],
      ...signedIn,
      413: jsonContent(errors[400].content['application/json'].schema, 'The photo is over 10 MB'),
    },
  }),
  get: createRoute({
    method: 'get',
    path: '/media/{id}',
    operationId: 'getMedia',
    tags,
    summary: 'Your photo and its processing state',
    request: { params: MediaId },
    responses: { 200: jsonContent(MediaAsset, 'The photo'), 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  variant: createRoute({
    method: 'get',
    path: '/media/{id}/{variant}',
    operationId: 'getMediaVariant',
    tags,
    summary: 'A photo at a size: yours, or on a recipe you can read',
    request: { params: VariantParams },
    responses: {
      200: {
        description: 'The photo',
        content: { 'image/webp': { schema: z.string().openapi({ format: 'binary' }) } },
      },
      400: errors[400],
      404: errors[404],
    },
  }),
};

const view = (a: {
  id: string;
  state: z.infer<typeof MediaAsset>['state'];
  width: number;
  height: number;
  failure: string | null;
}): z.infer<typeof MediaAsset> => ({
  id: a.id,
  state: a.state,
  width: a.width,
  height: a.height,
  failure: a.failure,
});

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function mediaApi(deps?: {
  db: Db;
  auth: Auth;
  media: media.MediaDeps;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars & ViewerVars> {
  const verified = { requireVerified: Boolean(deps?.requireEmailVerification) };
  const need = (): NonNullable<typeof deps> => {
    if (!deps) throw new Error('media routes ran without a database');
    return deps;
  };
  const app = newApi<UserVars & ViewerVars>();
  const user = requireUser(deps?.auth, verified);
  app.post(
    '/media',
    user,
    bodyLimit({
      maxSize: MAX_UPLOAD_BYTES + 64 * 1024,
      onError: (c: Context): Response => c.json({ error: TOO_BIG }, 413),
    }),
  );
  app.get('/media/:id', user);
  app.get('/media/:id/:variant', optionalUser(deps?.auth, verified));
  return app
    .openapi(r.upload, async (c) => {
      const { file } = c.req.valid('form');
      if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: TOO_BIG }, 413);
      const d = need();
      const asset = await media.upload(d.db, d.media, c.var.userId, new Uint8Array(await file.arrayBuffer()));
      return c.json(view(asset), 201);
    })
    .openapi(r.get, async (c) =>
      c.json(view(await media.getOwnAsset(need().db, c.req.valid('param').id, c.var.userId)), 200),
    )
    .openapi(r.variant, async (c) => {
      const { id, variant } = c.req.valid('param');
      const d = need();
      const file = await media.readVariant(d.db, d.media.storage, id, variant as VariantKind, c.var.viewerId);
      // An asset never changes (a new crop is a new upload), so any copy may be kept for good; only
      // photos on Public recipes may sit in shared caches.
      return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, {
        'Content-Type': 'image/webp',
        'Cache-Control': `${file.isPublic ? 'public' : 'private'}, max-age=31536000, immutable`,
        'X-Content-Type-Options': 'nosniff',
      });
    });
}
