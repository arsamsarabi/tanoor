// GET /ready: readiness. 200 when the database answers in time; 503 with the reason otherwise.
// Uptime monitors and the container healthcheck use it.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { jsonContent, newApi } from './openapi';

/** Resolves when the database answers. */
export type Ping = () => Promise<unknown>;

/** How long the database gets to answer before the server counts as not ready. */
export const READY_TIMEOUT_MS = 2000;

const Ready = z.object({ status: z.literal('ready') }).openapi('Ready');
const NotReady = z
  .object({
    status: z.literal('not-ready'),
    reason: z.string().openapi({ example: 'the database could not be reached' }),
  })
  .openapi('NotReady');

const readyRoute = createRoute({
  method: 'get',
  path: '/ready',
  operationId: 'getReady',
  tags: ['System'],
  summary: 'Readiness check: the database answers',
  responses: {
    200: jsonContent(Ready, 'Ready to serve requests'),
    503: jsonContent(NotReady, 'Not ready, and why'),
  },
});

/** Why the server isn't ready, or undefined when it is. */
async function notReadyReason(ping: Ping, timeoutMs: number): Promise<string | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  try {
    const result = await Promise.race([ping().then(() => 'answered' as const), timeout]);
    return result === 'timeout' ? `the database did not answer within ${timeoutMs} ms` : undefined;
  } catch {
    return 'the database could not be reached';
  } finally {
    clearTimeout(timer);
  }
}

export function readyApi(ping: Ping, timeoutMs: number = READY_TIMEOUT_MS): OpenAPIHono {
  return newApi().openapi(readyRoute, async (c) => {
    const reason = await notReadyReason(ping, timeoutMs);
    return reason ? c.json({ status: 'not-ready' as const, reason }, 503) : c.json({ status: 'ready' as const }, 200);
  });
}
