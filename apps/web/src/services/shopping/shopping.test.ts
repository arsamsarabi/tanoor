import { expect, test } from 'bun:test';
import { amountText, pantryName, parseItemLine, stepAmount } from './shopping';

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

test('a pantry drops an amount or a count, and keeps a name that starts with a number', () => {
  expect(pantryName(' 2 kg potatoes ')).toBe('potatoes');
  for (const [line, name] of [
    ['6 eggs', 'eggs'],
    ['2 potatoes', 'potatoes'],
    ['1 egg', 'egg'],
    ['½ lemon', 'lemon'],
    ['2-3 carrots', 'carrots'],
    ['12', '12'],
  ] as const) {
    expect(pantryName(line), line).toBe(name);
  }
  for (const name of ['5 spice', '7 up', '00 flour', '100s and 1000s', 'olive oil'])
    expect(pantryName(name)).toBe(name);
  expect(pantryName('  ')).toBeNull();
});
