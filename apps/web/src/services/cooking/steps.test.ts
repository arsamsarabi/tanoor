import { expect, test } from 'bun:test';
import { clampStep, flattenSteps } from './steps';

const step = (id: string, text: string): { id: string; text: string; image: null } => ({ id, text, image: null });

test('sections flatten in order with numbers that continue and the section name kept', () => {
  const steps = flattenSteps([
    { name: null, itemListElement: [step('a', 'Chop'), step('b', 'Fry')] },
    { name: 'Sauce', itemListElement: [step('c', 'Whisk')] },
  ]);
  expect(steps.map((s) => [s.number, s.id, s.section])).toEqual([
    [1, 'a', null],
    [2, 'b', null],
    [3, 'c', 'Sauce'],
  ]);
  expect(flattenSteps([])).toEqual([]);
});

test('step search values clamp into range', () => {
  expect([0, -3, 'abc', undefined, 1.5, 99, '2', 3].map((v) => clampStep(v, 3))).toEqual([1, 1, 1, 1, 1, 3, 2, 3]);
  expect(clampStep(5, 0)).toBe(1);
});
