import { expect, test } from 'bun:test';
import { formatBytes, percentOf } from './usage';

test('bytes read in the largest fitting unit', () => {
  expect([0, 1023, 1536, 5 * 1024 ** 2, 10 * 1024 ** 3].map(formatBytes)).toEqual([
    '0 B',
    '1023 B',
    '1.5 KB',
    '5 MB',
    '10 GB',
  ]);
});

test('percent of a limit, and none when the meter is off', () => {
  expect(percentOf(80, 100)).toBe(80);
  expect(percentOf(150, 100)).toBe(150);
  expect(percentOf(5, 0)).toBeNull();
});
