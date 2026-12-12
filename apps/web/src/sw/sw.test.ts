import { beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Loads the real sw.js into a fake worker scope: fake caches, fetch and event shim.
const source = readFileSync(join(import.meta.dir, 'sw.js'), 'utf8')
  .replace('__BUILD_ID__', 'b2')
  .replace('__PRECACHE__', JSON.stringify(['/assets/app-1.js']));

type Handler = (e: unknown) => void;
const handlers: Record<string, Handler> = {};
let store: Map<string, Map<string, Response>>;
let network: (req: Request) => Promise<Response>;

const key = (r: Request | string): string =>
  typeof r === 'string' ? new URL(r, 'https://t.test').pathname : new URL(r.url).pathname;
const fakeCaches = {
  open: async (name: string) => {
    const m = store.get(name) ?? new Map<string, Response>();
    store.set(name, m);
    return {
      match: async (r: Request | string) => m.get(key(r))?.clone(),
      put: async (r: Request | string, res: Response) => void m.set(key(r), res),
      addAll: async (urls: string[]) => {
        for (const u of urls) m.set(key(u), new Response(`cached ${u}`));
      },
    };
  },
  keys: async () => [...store.keys()],
  delete: async (n: string) => store.delete(n),
};

beforeEach(() => {
  store = new Map();
  for (const k of Object.keys(handlers)) delete handlers[k];
  network = async () => new Response('net');
  const self = {
    location: { origin: 'https://t.test' },
    addEventListener: (type: string, h: Handler) => void Object.assign(handlers, { [type]: h }),
  };
  new Function('self', 'caches', 'fetch', source)(self, fakeCaches, (r: Request) => network(r));
});

/** Dispatches a fetch event; returns the response, or null when the worker did not call respondWith. */
async function fetchEvent(url: string, init: RequestInit & { mode?: string } = {}): Promise<Response | null> {
  const { mode, ...rest } = init; // happy-dom refuses to construct a navigate request
  const request = new Request(url, rest);
  Object.defineProperty(request, 'mode', { value: mode ?? 'cors' });
  const out: Promise<Response>[] = [];
  handlers.fetch?.({ request, respondWith: (p: Promise<Response>) => void out.push(p) });
  return out[0] ? await out[0] : null;
}
const text = async (r: Response | null): Promise<string> => (r ? r.text() : 'NOT HANDLED');
const lifecycle = async (type: 'install' | 'activate'): Promise<void> => {
  const waits: Promise<unknown>[] = [];
  handlers[type]?.({ waitUntil: (x: Promise<unknown>) => void waits.push(x) });
  await Promise.all(waits);
};

test('install precaches / and the emitted assets into this build’s shell cache', async () => {
  await lifecycle('install');
  expect([...(store.get('tanoor-shell-b2')?.keys() ?? [])].sort()).toEqual(['/', '/assets/app-1.js']);
});

test('a navigation goes to the network, and the cached / answers when it fails', async () => {
  await lifecycle('install');
  expect(await text(await fetchEvent('https://t.test/recipes/x', { mode: 'navigate' }))).toBe('net');
  expect(store.get('tanoor-shell-b2')?.has('/recipes/x')).toBe(false);
  network = async () => {
    throw new TypeError('offline');
  };
  expect(await text(await fetchEvent('https://t.test/recipes/x', { mode: 'navigate' }))).toBe('cached /');
});

test('JSON api, auth, non-GET, cross-origin and Range requests are not handled', async () => {
  expect(await fetchEvent('https://t.test/api/recipes')).toBeNull();
  expect(await fetchEvent('https://t.test/api/auth/get-session')).toBeNull();
  expect(await fetchEvent('https://t.test/api/media/abc/thumb', { method: 'POST' })).toBeNull();
  expect(await fetchEvent('https://other.test/assets/x.js')).toBeNull();
  expect(await fetchEvent('https://t.test/api/media/abc/thumb', { headers: { range: 'bytes=0-9' } })).toBeNull();
  expect(await fetchEvent('https://t.test/api/media/abc/original')).toBeNull();
  expect(await fetchEvent('https://t.test/api/recipes', { mode: 'navigate' })).toBeNull();
});

test('a photo comes from the network; the cache answers only when the network fails', async () => {
  (await fakeCaches.open('tanoor-media-v1')).put('/api/media/abc/thumb', new Response('cached photo'));
  expect(await text(await fetchEvent('https://t.test/api/media/abc/thumb'))).toBe('net');
  network = async () => new Response('gone', { status: 404 });
  const res = await fetchEvent('https://t.test/api/media/abc/thumb');
  expect(res?.status).toBe(404);
  network = async () => {
    throw new TypeError('offline');
  };
  expect(await text(await fetchEvent('https://t.test/api/media/abc/thumb'))).toBe('cached photo');
});

test('the worker never writes the media cache', async () => {
  await fetchEvent('https://t.test/api/media/abc/thumb');
  expect(store.has('tanoor-media-v1')).toBe(false);
});

test('/assets: cache first; a miss caches only a 200 basic response', async () => {
  await lifecycle('install');
  expect(await text(await fetchEvent('https://t.test/assets/app-1.js'))).toBe('cached /assets/app-1.js');
  const opaque = new Response('chunk');
  Object.defineProperty(opaque, 'type', { value: 'opaque' });
  network = async () => opaque;
  expect(await text(await fetchEvent('https://t.test/assets/lazy.js'))).toBe('chunk');
  expect(store.get('tanoor-shell-b2')?.has('/assets/lazy.js')).toBe(false);
  const basic = new Response('chunk');
  Object.defineProperty(basic, 'type', { value: 'basic' });
  network = async () => basic;
  await fetchEvent('https://t.test/assets/lazy.js');
  expect(store.get('tanoor-shell-b2')?.has('/assets/lazy.js')).toBe(true);
  const bad = new Response('nope', { status: 404 });
  Object.defineProperty(bad, 'type', { value: 'basic' });
  network = async () => bad;
  await fetchEvent('https://t.test/assets/missing.js');
  expect(store.get('tanoor-shell-b2')?.has('/assets/missing.js')).toBe(false);
});

test('activate deletes old shell caches and keeps the media cache', async () => {
  for (const n of ['tanoor-shell-b1', 'tanoor-shell-b2', 'tanoor-media-v1']) await fakeCaches.open(n);
  await lifecycle('activate');
  expect([...store.keys()].sort()).toEqual(['tanoor-media-v1', 'tanoor-shell-b2']);
});
