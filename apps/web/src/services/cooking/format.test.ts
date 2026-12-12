import { expect, test } from 'bun:test';
import { formatClock } from './format';

test('the clock counts the part second as still left, and drops hours when there are none', () => {
  expect(formatClock(598_001)).toBe('9:59');
  expect(formatClock(598_000)).toBe('9:58');
  expect(formatClock(0)).toBe('0:00');
  expect(formatClock(-5)).toBe('0:00');
  expect(formatClock(4_198_000)).toBe('1:09:58');
});
