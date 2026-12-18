// The web app's API token settings. The secret appears only in the response that creates a token.
import { z } from '@hono/zod-openapi';
import { API_TOKEN_SCOPES } from '@tanoor/core/tokens';

export const TOKEN_LIMITS = { name: 60 } as const;

const Scope = z.enum(API_TOKEN_SCOPES).openapi('ApiTokenScope');

export const ApiToken = z
  .object({
    id: z.uuid(),
    name: z.string(),
    /** The first characters of the secret, to tell tokens apart. */
    prefix: z.string(),
    scopes: z.array(Scope),
    dateCreated: z.iso.datetime(),
    lastUsedAt: z.iso.datetime().nullable(),
    expiresAt: z.iso.datetime().nullable(),
    revokedAt: z.iso.datetime().nullable(),
  })
  .openapi('ApiToken');

export const ApiTokens = z
  .object({
    /** False when the operator turned tokens off: none can be made and none authenticates. */
    enabled: z.boolean(),
    /** What a new token may be given. */
    grantableScopes: z.array(Scope),
    /** The longest a token may live, in days. */
    maxDays: z.number().int(),
    /** The most live tokens one person may hold. */
    maxLive: z.number().int(),
    tokens: z.array(ApiToken),
  })
  .openapi('ApiTokens');

export const NewApiToken = z
  .object({
    name: z.string().trim().min(1).max(TOKEN_LIMITS.name),
    scopes: z.array(Scope).min(1).max(API_TOKEN_SCOPES.length),
    /** Defaults to a year, and may not be later than the operator's maximum. */
    expiresAt: z.iso.datetime().optional(),
  })
  .strict()
  .openapi('NewApiToken');

export const CreatedApiToken = z
  .object({ token: ApiToken, secret: z.string().describe('Shown once; only a hash is kept.') })
  .openapi('CreatedApiToken');

export const ApiTokenId = z.object({ id: z.uuid() });
