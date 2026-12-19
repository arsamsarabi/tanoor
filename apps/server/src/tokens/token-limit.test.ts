import { expect, test } from 'bun:test';
import type { Db } from '@tanoor/db';
import { tokenLimiter } from './token-limit';

test('when the counters cannot be written the request is let through, not failed', async () => {
  const broken = { execute: async (): Promise<never> => Promise.reject(new Error('db down')) } as unknown as Db;
  const limiter = tokenLimiter(broken, { minute: 1, day: 1 });
  expect(await limiter.hit('token')).toBeNull();
  expect(await limiter.hit('token')).toBeNull();
});

test('with both limits at 0 nothing is counted at all', async () => {
  const untouched = {} as unknown as Db; // any call on it would throw
  expect(await tokenLimiter(untouched, { minute: 0, day: 0 }).hit('token')).toBeNull();
});
