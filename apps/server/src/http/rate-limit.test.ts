import { expect, test } from 'bun:test';
import { createLimiter } from './rate-limit';

test('allows the limit, then refuses until the window passes', () => {
  let t = 0;
  const l = createLimiter({ limit: 3, windowMs: 1000, now: () => t });
  expect([1, 2, 3, 4].map(() => l.allow('a'))).toEqual([true, true, true, false]);
  t = 999;
  expect(l.allow('a')).toBe(false);
  t = 1000;
  expect(l.allow('a')).toBe(true);
});

test('keys do not share a budget', () => {
  const l = createLimiter({ limit: 1, windowMs: 1000 });
  expect([l.allow('a'), l.allow('b'), l.allow('a')]).toEqual([true, true, false]);
});

test('memory is bounded', () => {
  const l = createLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
  l.allow('a');
  l.allow('b');
  l.allow('c');
  // 'a' was dropped, so it starts fresh.
  expect(l.allow('a')).toBe(true);
});

test('hit reports what is left and when the window ends', () => {
  let t = 0;
  const l = createLimiter({ limit: 2, windowMs: 10_000, now: () => t });
  expect(l.hit('a')).toEqual({ allowed: true, limit: 2, remaining: 1, resetSeconds: 10 });
  t = 2500;
  expect(l.hit('a')).toEqual({ allowed: true, limit: 2, remaining: 0, resetSeconds: 8 });
  expect(l.hit('a')).toMatchObject({ allowed: false, remaining: 0, resetSeconds: 8 });
  t = 10_000;
  expect(l.hit('a')).toMatchObject({ allowed: true, remaining: 1, resetSeconds: 10 });
});
