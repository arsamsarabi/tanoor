import { expect, test } from 'bun:test';
import { DENSITIES } from './densities';
import { convertAmount, convertUnit, unitOf } from './units';

const q = (value: number, maxValue?: number) => (maxValue === undefined ? { value } : { value, maxValue });

test('imperial amounts become metric and are marked converted', () => {
  expect(convertAmount(q(1), 'cup', 'metric')).toEqual({ quantity: q(240), unitText: 'ml', converted: true });
  expect(convertAmount(q(2), 'tbsp', 'metric')).toEqual({ quantity: q(30), unitText: 'ml', converted: true });
  expect(convertAmount(q(1), 'tsp', 'metric')).toEqual({ quantity: q(5), unitText: 'ml', converted: true });
  expect(convertAmount(q(8), 'oz', 'metric')).toEqual({ quantity: q(230), unitText: 'g', converted: true });
  expect(convertAmount(q(3), 'lb', 'metric')).toEqual({ quantity: q(1.36), unitText: 'kg', converted: true });
  expect(convertAmount(q(1), 'gallon', 'metric')).toEqual({ quantity: q(3.79), unitText: 'l', converted: true });
});

test('metric amounts become US customary with kitchen fractions', () => {
  expect(convertAmount(q(250), 'ml', 'imperial')).toEqual({ quantity: q(1), unitText: 'cup', converted: true });
  expect(convertAmount(q(5), 'ml', 'imperial')).toEqual({ quantity: q(1), unitText: 'tsp', converted: true });
  expect(convertAmount(q(30), 'ml', 'imperial')).toEqual({ quantity: q(2), unitText: 'tbsp', converted: true });
  expect(convertAmount(q(100), 'g', 'imperial')).toEqual({ quantity: q(3.5), unitText: 'oz', converted: true });
  const lb = convertAmount(q(1.5), 'kg', 'imperial');
  expect(lb.unitText).toBe('lb');
  expect(lb.quantity.value).toBeCloseTo(3 + 1 / 3, 5);
  expect(convertAmount(q(1), 'l', 'imperial')).toEqual({ quantity: q(1), unitText: 'qt', converted: true });
});

test('units are matched case-insensitively, with dots and plurals', () => {
  for (const u of ['Cups', 'cup.', 'CUP']) expect(convertAmount(q(1), u, 'metric').unitText).toBe('ml');
  expect(convertAmount(q(2), 'fl. oz', 'metric').unitText).toBe('ml');
  expect(convertAmount(q(2), 'Tablespoons', 'metric').unitText).toBe('ml');
  expect(convertAmount(q(2), 'lbs', 'metric').unitText).toBe('g');
});

test('oz is weight and fl oz is volume', () => {
  expect(convertAmount(q(1), 'oz', 'metric').unitText).toBe('g');
  expect(convertAmount(q(1), 'fl oz', 'metric').unitText).toBe('ml');
});

test('as authored, same system, unknown and missing units pass through untouched', () => {
  expect(convertAmount(q(1), 'cup', 'as_authored')).toEqual({ quantity: q(1), unitText: 'cup', converted: false });
  expect(convertAmount(q(200), 'g', 'metric')).toEqual({ quantity: q(200), unitText: 'g', converted: false });
  expect(convertAmount(q(1), 'cup', 'imperial').converted).toBe(false);
  expect(convertAmount(q(2), 'cloves', 'metric').converted).toBe(false);
  expect(convertAmount(q(2), null, 'imperial').converted).toBe(false);
  expect(convertAmount(q(2), '', 'imperial').converted).toBe(false);
});

test('never crosses mass and volume', () => {
  expect(convertAmount(q(2), 'cup', 'metric').unitText).toBe('ml');
  expect(convertAmount(q(200), 'g', 'imperial').unitText).toBe('oz');
});

test('ranges convert both ends, and collapse when they round together', () => {
  expect(convertAmount(q(1, 2), 'cup', 'metric')).toEqual({ quantity: q(240, 470), unitText: 'ml', converted: true });
  expect(convertAmount(q(100, 100.5), 'g', 'imperial').quantity).toEqual(q(3.5));
});

test('metric rounding follows the size of the amount', () => {
  expect(convertAmount(q(0.25), 'tsp', 'metric').quantity).toEqual(q(1));
  expect(convertAmount(q(1), 'tbsp', 'metric').quantity).toEqual(q(15));
  expect(convertAmount(q(3), 'tbsp', 'metric').quantity).toEqual(q(45));
});

test('edge cases: zero, a unit named by a stray letter, and a figure that rounds up to a thousand', () => {
  expect(convertAmount(q(0), 'oz', 'metric').converted).toBe(false);
  expect(convertAmount(q(2), 'ls', 'metric').converted).toBe(false);
  expect(convertAmount(q(2), 'mls', 'imperial').unitText).toBe('tsp');
  expect(convertAmount(q(35.2), 'oz', 'metric')).toEqual({ quantity: q(1), unitText: 'kg', converted: true });
});

test('lengths and temperatures in a recipe line stay as written', () => {
  for (const unit of ['in', 'inches', 'cm', '°C', '°F', 'fahrenheit']) {
    for (const system of ['metric', 'imperial'] as const) {
      expect(convertAmount(q(2), unit, system)).toEqual({ quantity: q(2), unitText: unit, converted: false });
    }
  }
  expect(unitOf('c')).toBeNull();
});

test('convertUnit is exact within a dimension', () => {
  expect(convertUnit(1, 'lb', 'g')).toBeCloseTo(453.592);
  expect(convertUnit(3, 'tsp', 'tbsp')).toBeCloseTo(1);
  expect(convertUnit(1, 'gal', 'l')).toBeCloseTo(3.78541);
  expect(convertUnit(9, 'in', 'cm')).toBeCloseTo(22.86);
  expect(convertUnit(212, '°f', '°c')).toBeCloseTo(100);
  expect(convertUnit(-40, '°c', '°f')).toBeCloseTo(-40);
  expect(convertUnit(0, '°c', '°f')).toBeCloseTo(32);
  expect(convertUnit(2, 'Cups', 'millilitres')).toBeCloseTo(473.176);
});

test('mass and volume cross only with a density', () => {
  expect(convertUnit(1, 'cup', 'g')).toBeNull();
  expect(convertUnit(1, 'cup', 'g', 0.53)).toBeCloseTo(125.39, 1);
  expect(convertUnit(125.39164, 'g', 'cup', 0.53)).toBeCloseTo(1);
  expect(convertUnit(1, 'cm', 'g', 1)).toBeNull();
  expect(convertUnit(1, '°c', 'ml', 1)).toBeNull();
  expect(convertUnit(1, 'pinch', 'g', 1)).toBeNull();
  for (const d of Object.values(DENSITIES)) expect(d).toBeGreaterThan(0.3);
});
