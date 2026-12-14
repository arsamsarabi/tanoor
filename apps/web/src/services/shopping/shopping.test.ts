import { expect, test } from 'bun:test';
import { amountText, parseItemLine, parsePantryLine, stepAmount } from './shopping';

test('a typed line is split into amount, unit and name', () => {
  expect(parseItemLine('2 kg potatoes')).toEqual({ name: 'potatoes', quantity: { value: 2 }, unitText: 'kg' });
  expect(parseItemLine('milk, semi-skimmed')).toEqual({ name: 'milk, semi-skimmed', quantity: null, unitText: null });
  expect(parseItemLine('6 eggs')).toEqual({ name: 'eggs', quantity: { value: 6 }, unitText: null });
  expect(parseItemLine('12')).toEqual({ name: '12', quantity: null, unitText: null });
  expect(parseItemLine('   ')).toBeNull();
});

test('amounts are written with their unit and stepped by one', () => {
  expect(amountText({ quantity: { value: 1.5 }, unitText: 'kg' })).toBe('1½ kg');
  expect(amountText({ quantity: null, unitText: null })).toBe('');
  expect(stepAmount('', 1)).toBe('1');
  expect(stepAmount('', -1)).toBe('');
  expect(stepAmount('1½', 1)).toBe('2½');
  expect(stepAmount('2-3', -1)).toBe('1–2');
  expect(stepAmount('1', -1)).toBe('1');
  expect(stepAmount('a few', 1)).toBe('a few');
});

test('a pantry keeps a count or an amount, and a name that starts with a number whole', () => {
  expect(parsePantryLine(' 2 kg potatoes ')).toEqual({ name: 'potatoes', quantity: { value: 2 }, unitText: 'kg' });
  for (const [line, name, value] of [
    ['6 eggs', 'eggs', 6],
    ['2 potatoes', 'potatoes', 2],
    ['1 egg', 'egg', 1],
    ['½ lemon', 'lemon', 0.5],
  ] as const) {
    expect(parsePantryLine(line), line).toMatchObject({ name, quantity: { value } });
  }
  for (const name of ['5 spice', '7 up', '00 flour', '100s and 1000s', 'olive oil', '12'])
    expect(parsePantryLine(name)).toEqual({ name, quantity: null, unitText: null });
  expect(parsePantryLine('  ')).toBeNull();
});
