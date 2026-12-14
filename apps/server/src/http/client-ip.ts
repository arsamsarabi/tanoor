// The caller's address, for rate limits. X-Forwarded-For is only trusted behind our own proxy
// (TANOOR_TRUSTED_PROXY), and then only its last entry: the one the proxy appended itself. With two
// proxies (a tunnel in front of a reverse proxy) that entry is the tunnel's, so every visitor would
// share one limit: TANOOR_CLIENT_IP_HEADER names the header the outer one sets instead.
import type { Context } from 'hono';
import { getConnInfo } from 'hono/bun';

export function clientIp(c: Context, trustedProxy = false): string {
  if (trustedProxy) {
    const header = process.env.TANOOR_CLIENT_IP_HEADER;
    const named = header ? c.req.header(header)?.trim() : undefined;
    if (named) return named;
    const last = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (last) return last;
  }
  try {
    return getConnInfo(c).remote.address ?? 'local';
  } catch {
    // No Bun server behind the request (app.request() in tests).
    return 'local';
  }
}
