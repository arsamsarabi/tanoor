// Shared OpenAPI setup: the version and the helpers every route module uses.
import { OpenAPIHono, type z } from '@hono/zod-openapi';

/** The release workflow sets TANOOR_VERSION; /api/health and the OpenAPI document report it. */
export const version: string = process.env.TANOOR_VERSION ?? '0.0.0';

export const jsonContent = <T extends z.ZodType>(
  schema: T,
  description: string,
): { description: string; content: { 'application/json': { schema: T } } } => ({
  description,
  content: { 'application/json': { schema } },
});

export const newApi = (): OpenAPIHono => new OpenAPIHono();
