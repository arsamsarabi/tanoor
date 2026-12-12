import { expect, test } from 'bun:test';
import { readThrough } from './read-through';

const apiError = (status: number): Error => Object.assign(new Error('x'), { status });
const offlineError = (): TypeError => new TypeError('Failed to fetch');

test('an online answer is returned and saved', async () => {
  const saved: string[] = [];
  const v = await readThrough({
    online: async () => 'fresh',
    snapshot: async () => 'old',
    saved: async (x) => void saved.push(x),
  });
  expect([v, saved]).toEqual(['fresh', ['fresh']]);
});

test('a failing save does not fail the read', async () => {
  const v = await readThrough({
    online: async () => 'fresh',
    snapshot: async () => null,
    saved: async () => {
      throw new Error('quota');
    },
  });
  expect(v).toBe('fresh');
});

test('a network failure falls back to the snapshot; without one the error stands', async () => {
  const fail = async (): Promise<string> => {
    throw offlineError();
  };
  expect(await readThrough({ online: fail, snapshot: async () => 'old' })).toBe('old');
  await expect(readThrough({ online: fail, snapshot: async () => null })).rejects.toBeInstanceOf(TypeError);
});

test('403 and 404 do not fall back and revoke the snapshot; 401 and 500 are left alone', async () => {
  let revoked = 0;
  for (const status of [403, 404, 401, 500]) {
    await expect(
      readThrough({
        online: async () => {
          throw apiError(status);
        },
        snapshot: async () => 'old',
        revoked: async () => void revoked++,
      }),
    ).rejects.toMatchObject({ status });
  }
  expect(revoked).toBe(2);
});
