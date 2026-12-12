import { expect, test } from 'bun:test';
import { createQueryClient } from './query-client';

test('queries and mutations ignore the browser online flag, so nothing is paused or queued', () => {
  const d = createQueryClient().getDefaultOptions();
  expect(d.queries?.networkMode).toBe('always');
  expect(d.mutations?.networkMode).toBe('always');
});

test('a network failure is not retried; a server error is, up to 3 times', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as (n: number, e: unknown) => boolean;
  expect(retry(0, new TypeError('Failed to fetch'))).toBe(false);
  expect(retry(0, new Error('500'))).toBe(true);
  expect(retry(3, new Error('500'))).toBe(false);
});
