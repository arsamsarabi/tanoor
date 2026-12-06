import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConflictError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Auth } from '@/auth';
import { createApp } from './app';
import { handleError } from './errors';
import { readyApi } from './ready';

const answers = (): Promise<void> => Promise.resolve();

test('GET /api/health answers ok with the version', async () => {
  const res = await createApp({ ping: answers }).request('/api/health');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok', version: '0.0.0' });
});

test('responses carry security headers', async () => {
  const res = await createApp({ ping: answers }).request('/api/health');
  expect(res.headers.get('x-frame-options')).toBe('DENY');
});

test('GET /api/ready is 200 when the database answers', async () => {
  const res = await createApp({ ping: answers }).request('/api/ready');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: 'ready' });
});

test('GET /api/ready is 503 with the reason when the database fails', async () => {
  const res = await createApp({ ping: () => Promise.reject(new Error('ECONNREFUSED')) }).request('/api/ready');
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ status: 'not-ready', reason: 'the database could not be reached' });
});

test('readiness is 503 when the database does not answer in time', async () => {
  const res = await readyApi(() => new Promise(() => {}), 10).request('/ready');
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ status: 'not-ready', reason: 'the database did not answer within 10 ms' });
});

test('unknown /api paths answer a JSON 404', async () => {
  const res = await createApp({ ping: answers }).request('/api/nope');
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'Not found' });
});

test('the OpenAPI document is served', async () => {
  const res = await createApp({ ping: answers }).request('/api/openapi.json');
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ openapi: '3.1.0', info: { title: 'Tanoor API' } });
});

// serveStatic reads paths relative to the working directory (apps/server when these tests run).
const webDir = mkdtempSync('.web-test-');
mkdirSync(join(webDir, 'assets'));
writeFileSync(join(webDir, 'index.html'), '<h1>Tanoor</h1>');
writeFileSync(join(webDir, 'assets', 'app-abc123.js'), 'export {};');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

test('with a web dir, fingerprinted assets are cached for good', async () => {
  const res = await createApp({ ping: answers, webDir }).request('/assets/app-abc123.js');
  expect(res.status).toBe(200);
  expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
});

test('with a web dir, a missing asset is a 404, not index.html', async () => {
  const res = await createApp({ ping: answers, webDir }).request('/assets/missing.js');
  expect(res.status).toBe(404);
});

test('with a web dir, app routes fall back to index.html', async () => {
  const res = await createApp({ ping: answers, webDir }).request('/recipes/42');
  expect(res.status).toBe(200);
  expect(await res.text()).toBe('<h1>Tanoor</h1>');
  expect(res.headers.get('Cache-Control')).toBe('no-cache');
});

test('an unexpected error answers JSON 500 without leaking the cause; HTTPException passes through', async () => {
  const app = new Hono();
  app.onError(handleError);
  app.get('/boom', () => {
    throw new Error('secret detail');
  });
  app.get('/teapot', () => {
    throw new HTTPException(418, { message: 'short and stout' });
  });
  const boom = await app.request('/boom');
  expect(boom.status).toBe(500);
  expect(await boom.json()).toEqual({ error: 'Internal server error' });
  const teapot = await app.request('/teapot');
  expect(teapot.status).toBe(418);
  expect(await teapot.json()).toEqual({ error: 'short and stout' });
});

test('domain errors answer 404, 400 and 409 with their message', async () => {
  const app = new Hono();
  app.onError(handleError);
  const errors = [new NotFoundError('gone'), new ValidationError('bad'), new ConflictError('stale')];
  errors.forEach((e, i) => {
    app.get(`/e${i}`, () => {
      throw e;
    });
  });
  const res = await Promise.all(errors.map((_, i) => app.request(`/e${i}`)));
  expect(res.map((r) => r.status)).toEqual([404, 400, 409]);
  expect(await Promise.all(res.map((r) => r.json()))).toEqual([
    { error: 'gone' },
    { error: 'bad' },
    { error: 'stale' },
  ]);
});

test('createApp turns a throwing handler into the JSON 500', async () => {
  const auth = {
    handler: () => {
      throw new Error('secret detail');
    },
  } as unknown as Auth;
  const res = await createApp({ ping: answers, auth }).request('/api/auth/anything');
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'Internal server error' });
});

test('a Drizzle query error is logged without its bound params; a custom HTTPException response is kept', async () => {
  const app = new Hono();
  app.onError(handleError);
  app.get('/db', () => {
    const err = new Error('Failed query: select 1\nparams: secret-token', { cause: new Error('connection refused') });
    err.name = 'DrizzleQueryError';
    throw err;
  });
  app.get('/custom', () => {
    throw new HTTPException(429, { res: new Response('slow down', { status: 429, headers: { 'Retry-After': '9' } }) });
  });
  const lines: string[] = [];
  const realWrite = process.stderr.write;
  process.stderr.write = ((chunk: string | Uint8Array): boolean => {
    lines.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  try {
    expect((await app.request('/db')).status).toBe(500);
  } finally {
    process.stderr.write = realWrite;
  }
  expect(lines.join('')).not.toContain('secret-token');
  expect(lines.join('')).toContain('connection refused');
  const custom = await app.request('/custom');
  expect(custom.headers.get('Retry-After')).toBe('9');
  expect(await custom.text()).toBe('slow down');
});
