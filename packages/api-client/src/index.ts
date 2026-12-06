// The typed client for Tanoor's REST API, generated from the server's OpenAPI document.
// Regenerate after changing a route: bun run api:generate
import createClient, { type Client } from 'openapi-fetch';
import type { components, paths } from './schema';

export type TanoorClient = Client<paths>;
export type Schemas = components['schemas'];

/** Same-origin by default: the web app and the API share an origin (Vite proxies /api in dev). */
export const createTanoorClient = (
  baseUrl = '/api',
  // Looked up per request, not once at import, so tests can fake the network.
  fetch: (request: Request) => Promise<Response> = (request: Request): Promise<Response> => globalThis.fetch(request),
): TanoorClient => createClient<paths>({ baseUrl, fetch, credentials: 'same-origin' });
