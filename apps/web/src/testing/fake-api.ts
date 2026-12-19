// Fakes the network at `fetch`, the one external boundary, so pages run their real hooks and clients.
import { afterEach } from 'bun:test';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

export type Handler = (req: Request) => Response | Promise<Response>;
export interface FakeApi {
  /** Every request made so far, in order. */
  readonly requests: Request[];
}

/** Handlers are keyed by URL path; an unlisted path answers 404 `{}`. */
export function fakeApi(handlers: Record<string, Handler>): FakeApi {
  const requests: Request[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost:3000'), init);
    requests.push(req.clone());
    const handler = handlers[new URL(req.url).pathname];
    return handler ? handler(req) : Response.json({}, { status: 404 });
  }) as typeof fetch;
  return { requests };
}

/** A public `/api/instance` body; override what the test cares about. */
export const instanceBody = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Tanoor',
  needsSetup: false,
  onboarded: true,
  registration: 'open',
  exploreSignedOut: false,
  reportButton: false,
  social: false,
  passwordReset: true,
  passkeys: false,
  socialProviders: [],
  emailVerification: false,
  viewCounts: false,
  aiImport: false,
  features: { subscriptions: false },
  ...over,
});

export const signedOut = (): Response => Response.json(null);
export const jsonError = (status: number, message: string, code?: string): Response =>
  Response.json({ message, ...(code ? { code } : {}) }, { status });
