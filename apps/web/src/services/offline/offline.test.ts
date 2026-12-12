import { beforeEach, expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import { createOffline, type Offline } from './offline';
import { memoryMedia, memoryStore, SNAPSHOT_SCHEMA_VERSION, type SnapshotStore } from './snapshot';

type Recipe = Schemas['Recipe'];
const recipe = (id: string, photos: string[] = []): Recipe =>
  ({ id, name: id, image: photos[0] ?? null, gallery: photos.slice(1), recipeInstructions: [] }) as unknown as Recipe;

let store: SnapshotStore;
let media: ReturnType<typeof memoryMedia>;
let offline: Offline;
let clock: number;
beforeEach(() => {
  store = memoryStore();
  media = memoryMedia();
  clock = 1000;
  offline = createOffline(store, media, () => clock++);
});

test('save then get returns the snapshot for its user only', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1'), note: 'less salt' });
  expect((await offline.get('u1', 'r1'))?.note).toBe('less salt');
  expect(await offline.get('u2', 'r1')).toBeNull();
  expect(await offline.list('u2')).toEqual([]);
});

test('a snapshot with another version is ignored and deleted', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1') });
  const row = (await store.get('r1')) as Record<string, unknown>;
  await store.put({ ...row, schemaVersion: SNAPSHOT_SCHEMA_VERSION + 1 } as never);
  expect(await offline.get('u1', 'r1')).toBeNull();
  expect(await store.get('r1')).toBeUndefined();
});

test('re-opening keeps pinned and the note, and refreshes the recipe', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1'), note: 'n' });
  await offline.setPinned('r1', true);
  await offline.save({ userId: 'u1', recipe: { ...recipe('r1'), name: 'new' } });
  const s = await offline.get('u1', 'r1');
  expect(s).toMatchObject({ pinned: true, note: 'n', recipe: { name: 'new' } });
});

test('photos are cached for thumb and display, and kept while another snapshot lists them', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p1']) });
  await offline.save({ userId: 'u1', recipe: recipe('r2', ['p1', 'p2']) });
  expect([...media.urls].sort()).toEqual([
    '/api/media/p1/display',
    '/api/media/p1/thumb',
    '/api/media/p2/display',
    '/api/media/p2/thumb',
  ]);
  await offline.remove('r2');
  expect([...media.urls].sort()).toEqual(['/api/media/p1/display', '/api/media/p1/thumb']);
  await offline.remove('r1');
  expect(media.urls.size).toBe(0);
});

test('a photo dropped from a recipe is pruned on the next save', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p1']) });
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p2']) });
  expect([...media.urls].sort()).toEqual(['/api/media/p2/display', '/api/media/p2/thumb']);
});

test('eviction keeps 10 unpinned (newest opened) and every pinned one, with photos', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('old', ['po']) });
  await offline.setPinned('old', true);
  for (let i = 0; i < 11; i++) await offline.save({ userId: 'u1', recipe: recipe(`r${i}`, [`p${i}`]) });
  const ids = (await offline.list('u1')).map((s) => s.recipeId);
  expect(ids).toHaveLength(11);
  expect(ids).toContain('old');
  expect(ids).not.toContain('r0');
  expect(media.urls.has('/api/media/p0/thumb')).toBe(false);
  expect(media.urls.has('/api/media/po/thumb')).toBe(true);
});

test('unpinning an over-cap snapshot evicts it', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('first') });
  await offline.setPinned('first', true);
  for (let i = 0; i < 10; i++) await offline.save({ userId: 'u1', recipe: recipe(`r${i}`) });
  await offline.setPinned('first', false);
  expect(await offline.get('u1', 'first')).toBeNull();
});

test('setNote updates the snapshot; removeAll empties it', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p']) });
  await offline.setNote('r1', 'hello');
  expect((await offline.get('u1', 'r1'))?.note).toBe('hello');
  await offline.removeAll();
  expect(await offline.list('u1')).toEqual([]);
  expect(media.urls.size).toBe(0);
});

test('wipe empties both the store and the photos, and forgets the user', async () => {
  await offline.noteSession('u1');
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p']) });
  await offline.wipe();
  expect(await offline.list('u1')).toEqual([]);
  expect(media.urls.size).toBe(0);
  expect(await offline.deviceUserId()).toBeNull();
});

test('a session for another user wipes first; the same user does not', async () => {
  await offline.noteSession('u1');
  await offline.save({ userId: 'u1', recipe: recipe('r1') });
  await offline.noteSession('u1');
  expect(await offline.list('u1')).toHaveLength(1);
  await offline.noteSession('u2');
  expect(await offline.list('u1')).toEqual([]);
  expect(await offline.deviceUserId()).toBe('u2');
});

test('a failing photo does not stop the snapshot being saved', async () => {
  media.add = async () => {
    throw new Error('network');
  };
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p']) });
  expect(await offline.get('u1', 'r1')).not.toBeNull();
});

test('an online "no session" wipes a device that belongs to a user, and is harmless on a fresh one', async () => {
  await offline.noteSignedOut();
  await offline.noteSession('u1');
  await offline.save({ userId: 'u1', recipe: recipe('r1', ['p']) });
  await offline.noteSignedOut();
  expect(await offline.list('u1')).toEqual([]);
  expect(media.urls.size).toBe(0);
  expect(await offline.deviceUserId()).toBeNull();
});
