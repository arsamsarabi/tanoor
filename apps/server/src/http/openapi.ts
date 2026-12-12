// Shared OpenAPI setup: the version and the helpers every route module uses, so request
// validation failures all answer 400 with the same error shape.
import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context, Env, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';

/** The release workflow sets TANOOR_VERSION; /api/health and the OpenAPI document report it. */
export const version: string = process.env.TANOOR_VERSION ?? '0.0.0';

export const jsonContent = <T extends z.ZodType>(
  schema: T,
  description: string,
): { description: string; content: { 'application/json': { schema: T } } } => ({
  description,
  content: { 'application/json': { schema } },
});

export const ApiError = z.object({ error: z.string() }).openapi('Error');
export const errorResponses = {
  400: jsonContent(ApiError, 'Invalid request'),
  401: jsonContent(ApiError, 'Not signed in'),
  403: jsonContent(ApiError, 'Not allowed'),
  404: jsonContent(ApiError, 'Not found'),
  409: jsonContent(ApiError, 'Conflicts with the current state'),
  413: jsonContent(ApiError, 'The body is over 256 KB'),
  429: jsonContent(ApiError, 'Too many requests'),
} as const;

export const jsonBody = <T extends z.ZodType>(
  schema: T,
): { body: { required: true; content: { 'application/json': { schema: T } } } } => ({
  body: { required: true, content: { 'application/json': { schema } } },
});

/** Every request validation failure answers 400 with the shared error shape. */
export const newApi = <E extends Env = Env>(): OpenAPIHono<E> =>
  new OpenAPIHono<E>({
    // biome-ignore lint/nursery/useExplicitType: the hook's parameter types come from OpenAPIHono.
    defaultHook: (result, c): Response | undefined => {
      if (!result.success) return c.json({ error: result.error.issues.map((i) => i.message).join('; ') }, 400);
    },
  });

/** For write routes: bodies over 256 KB answer 413 before they are parsed (schema caps alone allow more). */
export const writeLimit: MiddlewareHandler = bodyLimit({
  maxSize: 256 * 1024,
  onError: (c: Context): Response => c.json({ error: 'This is too large to save.' }, 413),
});
