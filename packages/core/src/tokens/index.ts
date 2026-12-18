// API tokens: the closed list of scopes (docs/backlog platform-api-tokens-mcp.md section 4.2) and the limits that
// do not depend on the environment.

export const API_TOKEN_SCOPES = [
  'recipes:read',
  'recipes:write',
  'library:read',
  'library:write',
  'planner:read',
  'planner:write',
  'profile:read',
] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

/** The scopes a token may be created with so far; the rest of the vocabulary waits for the routes behind it. */
export const GRANTABLE_SCOPES: readonly ApiTokenScope[] = ['recipes:read'];

export const API_TOKEN_WINDOW_KINDS = ['minute', 'day'] as const;
export type ApiTokenWindowKind = (typeof API_TOKEN_WINDOW_KINDS)[number];

/** Live means not revoked and not expired. */
export const MAX_LIVE_TOKENS = 20;
/** Every secret starts with this, so it is easy to spot in a leak scan. */
export const TOKEN_PREFIX = 'tnr_';
