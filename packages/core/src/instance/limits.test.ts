import { expect, test } from 'bun:test';
import { softLimitLevel } from './limits';

test('warns from 80 % and past the limit; a limit of 0 is off', () => {
  expect([79, 80, 99, 100, 250].map((n) => softLimitLevel(n, 100))).toEqual(['ok', 'near', 'near', 'over', 'over']);
  expect(softLimitLevel(1_000_000, 0)).toBe('ok');
});
