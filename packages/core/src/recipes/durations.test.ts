import { expect, test } from 'bun:test';
import { isDuration, totalTime } from './durations';

test('ISO 8601 days, hours and minutes are accepted, anything else refused', () => {
  for (const ok of ['P1D', 'PT1H30M', 'PT45M', 'P1DT2H', 'P2DT3H4M']) expect(isDuration(ok)).toBe(true);
  for (const bad of ['', 'P', 'PT', 'P1W', 'P1Y', 'P1M', 'PT30S', 'PT1.5H', '1h', 'PT1H30', 'P1DT', 'PT-5M'])
    expect(isDuration(bad)).toBe(false);
});

test('totalTime is the given one, else prep plus cook, else none', () => {
  expect(totalTime({ prepTime: 'PT10M', cookTime: 'PT20M', totalTime: 'PT2H' })).toBe('PT2H');
  expect(totalTime({ prepTime: 'PT40M', cookTime: 'PT50M', totalTime: null })).toBe('PT1H30M');
  expect(totalTime({ prepTime: null, cookTime: 'P1D', totalTime: null })).toBe('P1D');
  expect(totalTime({ prepTime: 'PT15M', cookTime: null, totalTime: null })).toBe('PT15M');
  expect(totalTime({ prepTime: null, cookTime: null, totalTime: null })).toBeNull();
  expect(totalTime({ prepTime: 'PT0M', cookTime: null, totalTime: null })).toBe('PT0M');
});
