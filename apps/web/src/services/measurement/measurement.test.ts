import { expect, test } from 'bun:test';
import { amountOf, effectiveMeasurement, shownLine } from './measurement';

const cup = { quantity: { value: 1 }, unitText: 'cup' };

test('the cook own choice wins over the instance default, which wins over metric', () => {
  expect(effectiveMeasurement('imperial', 'metric')).toBe('imperial');
  expect(effectiveMeasurement(null, 'as_authored')).toBe('as_authored');
  expect(effectiveMeasurement(undefined, undefined)).toBe('metric');
});

test('converted lines keep what the author wrote', () => {
  const shown = shownLine(cup, 'metric');
  expect(amountOf(shown.line)).toBe('240 ml');
  expect(shown.authored).toBe('1 cup');
  expect(cup).toEqual({ quantity: { value: 1 }, unitText: 'cup' });
});

test('as authored, unknown units and amount-less lines are shown untouched', () => {
  expect(shownLine(cup, 'as_authored')).toEqual({ line: cup, authored: null });
  const clove = { quantity: { value: 2 }, unitText: 'cloves' };
  expect(shownLine(clove, 'metric')).toEqual({ line: clove, authored: null });
  const salt = { quantity: null, unitText: null };
  expect(shownLine(salt, 'imperial')).toEqual({ line: salt, authored: null });
});

test('scaling happens before conversion', () => {
  const shown = shownLine(cup, 'metric', 2);
  expect(amountOf(shown.line)).toBe('470 ml');
  expect(shown.authored).toBe('2 cup');
});
