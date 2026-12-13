// Fetching an address a user typed, without letting it reach anything private (SSRF). Every hop is
// resolved here, every resolved address must be public, and the connection goes to the checked address
// itself, so a name that changes its answer between the check and the connect (DNS rebinding) gains
// nothing. TLS still verifies the certificate against the name. Time and size are capped.
import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import { sourceUrl } from '@tanoor/core/import';
import { isPublicAddress } from './address';

export const FETCH_LIMITS = { redirects: 5, timeoutMs: 15_000, bytes: 5 * 1024 * 1024 } as const;

export class FetchError extends Error {
  constructor(
    readonly reason: 'refused' | 'network' | 'status' | 'too_large',
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
  /** Worth another try later. */
  get transient(): boolean {
    if (this.reason === 'refused') return false;
    return this.reason === 'network' || (this.status !== undefined && (this.status === 429 || this.status >= 500));
  }
}

export interface FetchOptions {
  accept: string;
  /** One `host:port` allowed to have a private address. For the end-to-end tests' fixture server only. */
  testHost?: string | undefined;
  resolve?: (host: string) => Promise<string[]>;
  timeoutMs?: number;
  maxBytes?: number;
}

const resolveAll = async (host: string): Promise<string[]> =>
  (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);

/** `work`, unless the deadline comes first: a DNS lookup takes no signal of its own. */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = (): void => reject(new FetchError('network', 'timed out'));
    if (signal.aborted) stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/** The address to connect to for this URL: checked, or refused. */
async function checkedAddress(url: URL, options: FetchOptions, signal: AbortSignal): Promise<string> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await untilAborted((options.resolve ?? resolveAll)(host), signal);
  } catch (err) {
    // A name that doesn't resolve is refused just like a private one, so neither retries and the time an
    // import takes can't tell which names exist on the operator's network.
    throw err instanceof FetchError ? err : new FetchError('refused', `cannot resolve ${host}`);
  }
  const [first] = addresses;
  if (!first) throw new FetchError('refused', `cannot resolve ${host}`);
  if (options.testHost !== `${host}:${port}` && !addresses.every(isPublicAddress)) {
    throw new FetchError('refused', `${host} is not a public address`);
  }
  return first;
}

function get(url: URL, address: string, accept: string, signal: AbortSignal): Promise<IncomingMessage> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const secure = url.protocol === 'https:';
  return new Promise((resolve, reject) => {
    const req = (secure ? httpsRequest : httpRequest)(
      {
        host: address,
        port: url.port || (secure ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        // No pooled connection: each one must be to the address just checked.
        agent: false,
        signal,
        ...(secure && !isIP(host) ? { servername: host } : {}),
        headers: { host: url.host, accept, 'accept-encoding': 'identity', 'user-agent': 'Tanoor recipe import' },
      },
      resolve,
    );
    req.on('error', (err) => reject(new FetchError('network', err.message)));
    // A 101 is neither a response nor an error: without these the promise would never settle.
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      reject(new FetchError('status', 'answered 101', 101));
    });
    req.on('close', () => reject(new FetchError('network', 'closed without an answer')));
    req.end();
  });
}

async function read(res: IncomingMessage, maxBytes: number, signal: AbortSignal): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  const stop = (): void => void res.destroy(new FetchError('network', 'timed out'));
  signal.addEventListener('abort', stop, { once: true });
  if (signal.aborted) stop();
  try {
    for await (const chunk of res as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > maxBytes) throw new FetchError('too_large', `more than ${maxBytes} bytes`);
      chunks.push(chunk);
    }
    if (signal.aborted) throw new FetchError('network', 'timed out');
  } catch (err) {
    throw err instanceof FetchError ? err : new FetchError('network', String(err));
  } finally {
    signal.removeEventListener('abort', stop);
    res.destroy();
  }
  const body = Buffer.concat(chunks);
  // Asked for identity, but some servers compress anyway.
  const encoding = res.headers['content-encoding'];
  const inflate =
    encoding === 'gzip'
      ? gunzipSync
      : encoding === 'br'
        ? brotliDecompressSync
        : encoding === 'deflate'
          ? inflateSync
          : null;
  if (!inflate) return body;
  try {
    return inflate(body, { maxOutputLength: maxBytes });
  } catch {
    throw new FetchError('too_large', 'compressed body too large or broken');
  }
}

/** The text at `address` after at most five redirects, each checked like the first request. */
export async function fetchText(address: string, options: FetchOptions): Promise<string> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? FETCH_LIMITS.timeoutMs);
  let next = address;
  for (let hop = 0; hop <= FETCH_LIMITS.redirects; hop++) {
    const href = sourceUrl(next);
    if (!href) throw new FetchError('refused', 'not a web address');
    const url = new URL(href);
    const address = await checkedAddress(url, options, signal);
    const res = await untilAborted(get(url, address, options.accept, signal), signal);
    const status = res.statusCode ?? 0;
    const { location } = res.headers;
    if (status >= 300 && status < 400 && location) {
      res.destroy();
      if (!URL.canParse(location, url.href)) throw new FetchError('refused', 'bad redirect');
      next = new URL(location, url).href;
      continue;
    }
    if (status !== 200) {
      res.destroy();
      // A bot check (Vercel, Cloudflare) wants a browser: asking again gets the same answer.
      const checked = ['x-vercel-mitigated', 'cf-mitigated'].some((h) => res.headers[h] === 'challenge');
      throw new FetchError(checked ? 'refused' : 'status', `answered ${status}`, status);
    }
    const body = await read(res, options.maxBytes ?? FETCH_LIMITS.bytes, signal);
    const charset = /charset="?([\w-]+)/i.exec(res.headers['content-type'] ?? '')?.[1];
    try {
      return new TextDecoder((charset ?? 'utf-8') as 'utf-8').decode(body);
    } catch {
      return new TextDecoder().decode(body);
    }
  }
  throw new FetchError('refused', 'too many redirects');
}
