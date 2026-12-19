// The API description for people who use API tokens: only the operations a token may call, each with the
// scope it needs, read from ROUTE_POLICY so the two cannot drift. The full document (/api/openapi.json) stays
// as it is for the web client generator.
import { ANY_TOKEN, ROUTE_POLICY, SESSION_ONLY } from '@/tokens';

/**
 * The version of the token-facing API, separate from the app version. Bump the minor number when an operation,
 * a scope or an optional field is added, the patch number for fixes to the description only, and the major
 * number for a removal or a change that can break a client. Say so in docs/CHANGELOG.md, under the same words.
 */
export const API_VERSION = '1.0.0';

type Json = Record<string, unknown>;

const errorBody = { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } };
const RATE_HEADERS = {
  'RateLimit-Limit': { $ref: '#/components/headers/RateLimit-Limit' },
  'RateLimit-Remaining': { $ref: '#/components/headers/RateLimit-Remaining' },
  'RateLimit-Reset': { $ref: '#/components/headers/RateLimit-Reset' },
};
const intHeader = (description: string): Json => ({ description, schema: { type: 'integer' } });

/** `GET /media/{id}/{variant}` as ROUTE_POLICY writes it: `GET /media/:id/:variant`. */
const policyKey = (method: string, path: string): string =>
  `${method.toUpperCase()} ${path.replace(/\{(\w+)\}/g, ':$1')}`;

/** The scope of every operation a token may call, keyed as ROUTE_POLICY is. */
export function tokenScopes(): Record<string, string> {
  return Object.fromEntries(Object.entries(ROUTE_POLICY).filter(([, p]) => p !== SESSION_ONLY && p !== ANY_TOKEN));
}

/** `full` is the API's own document, whose paths are without the /api prefix; the result's paths carry it. */
export function publicDocument(full: Json, serverUrl: string): Json {
  const paths: Record<string, Json> = {};
  for (const [path, ops] of Object.entries((full.paths ?? {}) as Record<string, Json>)) {
    for (const [method, op] of Object.entries(ops)) {
      const scope = ROUTE_POLICY[policyKey(method, path)];
      if (!scope || scope === SESSION_ONLY || scope === ANY_TOKEN) continue;
      const o = op as { responses?: Json };
      const served = `/api${path}`;
      paths[served] = {
        ...paths[served],
        [method]: {
          ...o,
          security: [{ bearerAuth: [scope] }],
          'x-required-scope': scope,
          responses: {
            ...o.responses,
            401: { $ref: '#/components/responses/Unauthorized' },
            403: { $ref: '#/components/responses/Forbidden' },
            429: { $ref: '#/components/responses/TooManyRequests' },
          },
        },
      };
    }
  }
  const components = (full.components ?? {}) as Json;
  return {
    openapi: '3.1.0',
    info: {
      title: 'Tanoor API (API tokens)',
      version: API_VERSION,
      description:
        'The operations an API token may call. Send `Authorization: Bearer tnr_...`. A token sees what its owner would see in the app. Guide: docs/api/README.md.',
    },
    servers: [{ url: serverUrl, description: 'Your Tanoor instance' }],
    paths,
    components: {
      ...components,
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'tnr_...',
          description: 'A personal API token made under Preferences, Data, API tokens.',
        },
      },
      headers: {
        'RateLimit-Limit': intHeader("Requests allowed in the tighter of the token's two windows (minute, day)."),
        'RateLimit-Remaining': intHeader('Requests left in that window.'),
        'RateLimit-Reset': intHeader('Seconds until that window resets.'),
        'Retry-After': intHeader('Seconds to wait before trying again.'),
      },
      responses: {
        Unauthorized: {
          description: 'The token is unknown, revoked, expired or its owner is banned.',
          content: errorBody,
        },
        Forbidden: {
          description: 'The token lacks the scope this operation needs, or the route is closed to tokens.',
          content: errorBody,
        },
        TooManyRequests: {
          description: 'The token is over its minute or day limit (or too many wrong secrets came from one address).',
          headers: { ...RATE_HEADERS, 'Retry-After': { $ref: '#/components/headers/Retry-After' } },
          content: errorBody,
        },
      },
    },
  };
}
