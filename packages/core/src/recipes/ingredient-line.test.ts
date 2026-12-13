import { describe, expect, test } from 'bun:test';
import { splitIngredientLine } from './ingredient-line';

const parts = (line: string): unknown[] => {
  const l = splitIngredientLine(line);
  return [l?.amount?.text, l?.unitText, l?.name, l?.preparation, l?.optional];
};

describe('splitIngredientLine, lines as recipe plugins write them', () => {
  test('a second measure moves to the preparation', () => {
    expect(parts('2 cups / 360g  basmati rice, uncooked ((Note 1))')).toEqual([
      '2',
      'cups',
      'basmati rice',
      'or 360g, uncooked (Note 1)',
      false,
    ]);
    expect(parts('3 litres / 3 quarts   water')).toEqual(['3', 'litres', 'water', 'or 3 quarts', false]);
  });

  test('doubled and empty brackets are tidied', () => {
    expect(parts('1 1/2 tsp rose water ((optional))')).toEqual(['1 1/2', 'tsp', 'rose water', '', true]);
    expect(parts('1/2 cup / 125 ml  oil (, neutral (or butter!))')).toEqual([
      '1/2',
      'cup',
      'oil',
      'or 125 ml, neutral (or butter!)',
      false,
    ]);
  });

  test('a comma inside brackets does not start the preparation', () => {
    expect(parts('2 eggs (large, free range), beaten')).toEqual(['2', '', 'eggs (large, free range)', 'beaten', false]);
  });

  test('a bracket left open does not hide the comma', () => {
    expect(parts('1 onion (about 200g, chopped')).toEqual(['1', '', 'onion (about 200g', 'chopped', false]);
  });

  test('a slash that is not a second measure stays in the name', () => {
    expect(parts('1 cup / your favourite stock')).toEqual(['1', 'cup', '/ your favourite stock', '', false]);
  });
});
