import { afterAll, describe, expect, test } from 'bun:test';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { gzipSync } from 'node:zlib';
import { isPublicAddress } from './address';
import { FetchError, type FetchOptions, fetchText } from './fetch';

test('only public addresses are allowed', () => {
  for (const a of ['8.8.8.8', '93.184.215.14', '2606:4700::1111']) expect(isPublicAddress(a)).toBe(true);
  for (const a of [
    '127.0.0.1',
    '10.1.2.3',
    '172.31.0.1',
    '192.168.0.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'not an address',
  ]) {
    expect(isPublicAddress(a), a).toBe(false);
  }
});

const server = createServer((req, res) => {
  const to = (location: string): void => void res.writeHead(302, { location }).end();
  if (req.url === '/ok') res.end(`host ${req.headers.host}`);
  else if (req.url === '/gzip') res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync('a'.repeat(5000)));
  else if (req.url === '/big') res.end('a'.repeat(5000));
  else if (req.url === '/slow') res.writeHead(200).write('a');
  else if (req.url === '/hop') to('/ok');
  else if (req.url === '/loop') to('/loop');
  else if (req.url === '/metadata') to('http://169.254.169.254/latest');
  else if (req.url === '/inward') to(`http://127.0.0.1:${port}/ok`);
  else if (req.url === '/file') to('file:///etc/passwd');
  else if (req.url === '/bot-check') res.writeHead(429, { 'x-vercel-mitigated': 'challenge' }).end();
  else if (req.url === '/busy') res.writeHead(429).end();
  else res.writeHead(503).end();
});
server.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const port = (server.address() as { port: number }).port;
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

// `fixture.test` stands in for a public name that the test is allowed to reach on this machine.
const base = `http://fixture.test:${port}`;
const options: FetchOptions = {
  accept: 'text/html',
  testHost: `fixture.test:${port}`,
  resolve: async () => ['127.0.0.1'],
};
const failure = async (path: string, over: Partial<FetchOptions> = {}): Promise<FetchError> =>
  fetchText(`${base}${path}`, { ...options, ...over }).then(
    () => Promise.reject(new Error(`${path} was fetched`)),
    (err: FetchError) => err,
  );

describe('fetchText', () => {
  test('connects to the resolved address with the name as Host, through a redirect', async () => {
    expect(await fetchText(`${base}/hop`, options)).toBe(`host fixture.test:${port}`);
  });

  test('refuses a private address, and a name that resolves to one', async () => {
    expect((await failure('/ok', { testHost: undefined })).reason).toBe('refused');
    expect((await failure('/ok', { testHost: undefined, resolve: async () => ['8.8.8.8', '10.0.0.1'] })).reason).toBe(
      'refused',
    );
    const literal = await fetchText(`http://127.0.0.1:${port}/ok`, { accept: 'text/html' }).catch((e) => e);
    expect(literal.reason).toBe('refused');
  });

  test('checks every redirect hop', async () => {
    for (const path of ['/metadata', '/inward', '/file', '/loop'])
      expect((await failure(path)).reason, path).toBe('refused');
  });

  test('resolves once per hop and connects to that answer (no rebinding)', async () => {
    let calls = 0;
    await fetchText(`${base}/ok`, {
      ...options,
      resolve: async () => {
        calls += 1;
        return ['127.0.0.1'];
      },
    });
    expect(calls).toBe(1);
  });

  test('caps size, also after decompression, and time', async () => {
    expect((await failure('/big', { maxBytes: 100 })).reason).toBe('too_large');
    expect((await failure('/gzip', { maxBytes: 100 })).reason).toBe('too_large');
    const slow = await failure('/slow', { timeoutMs: 300 });
    expect([slow.reason, slow.transient]).toEqual(['network', true]);
    expect((await failure('/ok', { resolve: () => new Promise(() => {}), timeoutMs: 100 })).transient).toBe(true);
  });

  test('a bot check is not worth retrying; a plain 429 is', async () => {
    expect((await failure('/bot-check')).transient).toBe(false);
    expect((await failure('/busy')).transient).toBe(true);
  });

  test('a 5xx is worth retrying', async () => {
    const err = await failure('/down');
    expect([err.status, err.transient]).toEqual([503, true]);
  });

  // The deadline fires after the work is done; nothing may be left to reject unhandled and kill the worker.
  test('the deadline passing afterwards raises nothing, for names and literal addresses', async () => {
    const stray: unknown[] = [];
    const note = (reason: unknown): void => void stray.push(reason);
    process.on('unhandledRejection', note);
    process.on('uncaughtException', note);
    await fetchText(`${base}/ok`, { ...options, timeoutMs: 100 });
    await fetchText(`http://127.0.0.1:${port}/ok`, { accept: 'text/html', timeoutMs: 100 }).catch(() => {});
    await fetchText(`http://127.0.0.1:${port}/ok`, {
      accept: 'text/html',
      testHost: `127.0.0.1:${port}`,
      timeoutMs: 100,
    });
    await Bun.sleep(250);
    process.off('unhandledRejection', note);
    process.off('uncaughtException', note);
    expect(stray).toEqual([]);
  });

  test('a 101 reply settles at once instead of hanging the job', async () => {
    const tcp = createTcpServer((socket) => {
      socket.on('error', () => {});
      socket.once('data', () =>
        socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n'),
      );
    });
    await new Promise<void>((r) => tcp.listen(0, '127.0.0.1', r));
    const at = (tcp.address() as { port: number }).port;
    const err = await fetchText(`http://fixture.test:${at}/`, {
      ...options,
      testHost: `fixture.test:${at}`,
      timeoutMs: 2000,
    }).catch((e: FetchError) => e);
    tcp.close();
    expect(err).toBeInstanceOf(FetchError);
  });

  test('an unknown name is refused like a private one, without a retry', async () => {
    const err = await failure('/ok', { resolve: () => Promise.reject(new Error('ENOTFOUND')) });
    expect([err.reason, err.transient]).toEqual(['refused', false]);
  });
});
