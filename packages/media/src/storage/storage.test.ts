import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertKey, LocalStorage } from './storage';

const root = await mkdtemp(join(tmpdir(), 'tanoor-media-'));
afterAll(() => rm(root, { recursive: true, force: true }));

test('put, get and delete round-trip', async () => {
  const store = new LocalStorage(root);
  await store.put('a1/display-v1.webp', new Uint8Array([1, 2, 3]));
  expect(await store.get('a1/display-v1.webp')).toEqual(new Uint8Array([1, 2, 3]));
  await store.delete('a1/display-v1.webp');
  expect(await store.get('a1/display-v1.webp')).toBeNull();
  await store.delete('a1/display-v1.webp');
});

test('keys that could leave the root are refused', () => {
  for (const key of ['../etc/passwd', '/etc/passwd', 'a/../../b', 'a//b', '', 'a/./b', '.hidden', 'a\\b'])
    expect(() => assertKey(key)).toThrow();
  expect(() => assertKey('a1/thumb-v1.webp')).not.toThrow();
});
