import { expect, test } from 'bun:test';
import { formatQuantity, parseQuantity, scaleQuantity } from './quantities';

test('parses whole numbers, decimals, fractions, mixed numbers and ranges', () => {
  expect(parseQuantity('2')).toEqual({ value: 2 });
  expect(parseQuantity('0.25')).toEqual({ value: 0.25 });
  expect(parseQuantity('3/4')).toEqual({ value: 0.75 });
  expect(parseQuantity('1 1/2')).toEqual({ value: 1.5 });
  expect(parseQuantity('½')).toEqual({ value: 0.5 });
  expect(parseQuantity('1½')).toEqual({ value: 1.5 });
  expect(parseQuantity('2-3')).toEqual({ value: 2, maxValue: 3 });
  expect(parseQuantity('1/2 – 1')).toEqual({ value: 0.5, maxValue: 1 });
  expect(parseQuantity('1⁄2')).toEqual({ value: 0.5 });
  expect(parseQuantity('⅙')).toEqual({ value: 1 / 6 });
  // No space means a plain fraction, not a mixed number.
  expect(parseQuantity('11/2')).toEqual({ value: 5.5 });
  expect(parseQuantity('12/4')).toEqual({ value: 3 });
});

test('refuses non-positive, falling, empty and nonsense input', () => {
  for (const bad of ['', 'abc', '0', '-1', '1/0', '3-2', '2-2', '1-2-3', '0-1', '1..5'])
    expect(parseQuantity(bad)).toBeNull();
});

test('formats common fractions and parses back to the same value', () => {
  expect(formatQuantity({ value: 1.5 })).toBe('1½');
  expect(formatQuantity({ value: 2 })).toBe('2');
  expect(formatQuantity({ value: 0.25, maxValue: 0.5 })).toBe('¼–½');
  for (const q of [
    { value: 1 / 3 },
    { value: 2 + 2 / 3 },
    { value: 0.125 },
    { value: 4, maxValue: 5.5 },
    { value: 0.3 },
  ])
    expect(parseQuantity(formatQuantity(q))).toEqual(q);
});

test('rounded decimals close to a common fraction show as that fraction', () => {
  // Only ½ ¼ ¾ are in the bundled font; the rest print as plain fractions.
  expect(formatQuantity({ value: 0.33 })).toBe('1/3');
  expect(formatQuantity({ value: 1.67 })).toBe('1 2/3');
  expect(formatQuantity({ value: 0.125 })).toBe('1/8');
  expect(formatQuantity({ value: 0.3 })).toBe('0.3');
  expect(formatQuantity({ value: 2.75 })).toBe('2¾');
});

test('scaleQuantity multiplies and rounds for the kitchen', () => {
  const f = (v: number, k: number): string => formatQuantity(scaleQuantity({ value: v }, k));
  expect(f(1.5, 2)).toBe('3');
  expect(f(0.75, 2 / 3)).toBe('½');
  expect(f(1, 1 / 3)).toBe('1/3');
  expect(f(0.04, 1)).toBe('0.04');
  expect(f(0.04, 1.2)).toBe('0.05');
  expect(f(6.15, 2)).toBe('12½');
  expect(f(237, 1.01)).toBe('239');
  expect(scaleQuantity({ value: 1.3333 }, 1)).toEqual({ value: 1.3333 });
});

test('scaleQuantity scales both ends of a range, and collapses one that rounds to a point', () => {
  expect(scaleQuantity({ value: 2, maxValue: 3 }, 1.5)).toEqual({ value: 3, maxValue: 4.5 });
  expect(scaleQuantity({ value: 200, maxValue: 200.1 }, 2)).toEqual({ value: 400 });
});

test('scaleQuantity leaves amounts alone for a factor that is 1 within float noise', () => {
  expect(scaleQuantity({ value: 0.7 }, 1.0000000001)).toEqual({ value: 0.7 });
  expect(scaleQuantity({ value: 0.7 }, 3 * (1 / 3))).toEqual({ value: 0.7 });
  expect(formatQuantity(scaleQuantity({ value: 99.9 }, 1.5))).toBe('150');
  expect(formatQuantity(scaleQuantity({ value: 9.99 }, 2))).toBe('20');
});
