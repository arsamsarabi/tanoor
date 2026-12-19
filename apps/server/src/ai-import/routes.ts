// AI-assisted import: text, a link or a photo become a Private draft the person reviews. Off (404) unless
// the operator set an API key; session only, so an API token can never spend the operator's key.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { ApiError, errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { MAX_UPLOAD_BYTES } from '@/media/schemas';
import { AiImportInput, AiImportResult, AiPhotoForm } from './schemas';
import type { AiFailure, AiImporter } from './service';

const tags: string[] = ['Imports'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const noRecipe = jsonContent(ApiError, 'No recipe could be made from this');
const overLimit = jsonContent(ApiError, 'Over a limit (per minute, per day, or one at a time)');
const unavailable = jsonContent(ApiError, 'The AI service is not available');

const r = {
  create: createRoute({
    method: 'post',
    path: '/imports/ai',
    operationId: 'createAiImport',
    tags,
    summary: 'Make a Private draft recipe from pasted text or a link, with AI',
    description:
      'Needs the operator to have set an AI key (`GET /instance` says `aiImport`); answers 404 otherwise. AI output can be wrong: the draft is flagged as not checked.',
    request: jsonBody(AiImportInput),
    responses: {
      201: jsonContent(AiImportResult, 'The draft'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      413: errors[413],
      422: noRecipe,
      429: overLimit,
      502: unavailable,
    },
  }),
  photo: createRoute({
    method: 'post',
    path: '/imports/ai/photo',
    operationId: 'createAiPhotoImport',
    tags,
    summary: 'Make a Private draft recipe from a photo of a recipe, with AI',
    description: 'Like `POST /imports/ai`. The photo is read and thrown away; it is not stored.',
    request: { body: { required: true, content: { 'multipart/form-data': { schema: AiPhotoForm } } } },
    responses: {
      201: jsonContent(AiImportResult, 'The draft'),
      400: errors[400],
      ...signedIn,
      404: errors[404],
      413: errors[413],
      422: noRecipe,
      429: overLimit,
      502: unavailable,
    },
  }),
};

const LIMITS = {
  limit_minute: 'You have started several AI imports. Try again in a minute.',
  limit_user_day: "You've used today's AI imports. Try again tomorrow.",
  limit_day: "This Tanoor's AI imports for today are used up. Try again tomorrow.",
  busy: 'Wait for your other AI import to finish, then try again.',
} as const;
const NOT_SET_UP = 'AI import is not set up on this Tanoor.';
const TOO_BIG = 'That is too large for AI import. Use less text, a shorter page or a smaller photo.';
const UNAVAILABLE = "AI import isn't available right now. Try again later.";
const UNREADABLE = "Couldn't make a recipe from that. Check it holds a recipe, or write it yourself.";

/** The status and words for a failure. */
function describe(failure: AiFailure, message?: string): { status: 400 | 413 | 422 | 429 | 502; error: string } {
  switch (failure) {
    case 'bad_input':
      return { status: 400, error: message ?? 'That can not be imported.' };
    case 'too_large':
      return { status: 413, error: TOO_BIG };
    case 'unreadable':
      return { status: 422, error: UNREADABLE };
    case 'unavailable':
      return { status: 502, error: UNAVAILABLE };
    default:
      return { status: 429, error: LIMITS[failure] };
  }
}

/** Without `deps` (the OpenAPI dump) the routes are described but never run. `aiImport` is absent when the feature is off. */
export function aiImportApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
  aiImport: AiImporter | undefined;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  app.use('/imports/ai', user);
  app.use('/imports/ai/photo', user);
  app.on('POST', '/imports/ai', writeLimit);
  app.on(
    'POST',
    '/imports/ai/photo',
    bodyLimit({
      maxSize: MAX_UPLOAD_BYTES + 64 * 1024,
      onError: (c: Context): Response => c.json({ error: TOO_BIG }, 413),
    }),
  );
  return app
    .openapi(r.create, async (c) => {
      if (!deps?.aiImport) return c.json({ error: NOT_SET_UP }, 404);
      const result = await deps.aiImport(c.var.userId, c.req.valid('json'));
      if ('recipeId' in result) return c.json(result, 201);
      const { status, error } = describe(result.failure, result.message);
      return c.json({ error }, status);
    })
    .openapi(r.photo, async (c) => {
      if (!deps?.aiImport) return c.json({ error: NOT_SET_UP }, 404);
      const { file } = c.req.valid('form');
      if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: TOO_BIG }, 413);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await deps.aiImport(c.var.userId, { kind: 'photo', bytes });
      if ('recipeId' in result) return c.json(result, 201);
      const { status, error } = describe(result.failure, result.message);
      return c.json({ error }, status);
    });
}
