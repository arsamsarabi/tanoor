import { expect, test } from 'bun:test';
import { type IngredientUse, mergeIngredients } from './merge';

const use = (name: string, value: number | null = null, unitText: string | null = null, factor = 1): IngredientUse => ({
  name,
  quantity: value === null ? null : { value },
  unitText,
  factor,
});
const merged = (...uses: IngredientUse[]): string[] =>
  mergeIngredients(uses).map((m) =>
    [m.quantity?.value, m.quantity?.maxValue, m.unitText, m.name].filter((x) => x != null).join(' '),
  );

test.each<[string, IngredientUse[], string[]]>([
  ['same unit', [use('flour', 200, 'g'), use('Flour', 150, 'grams')], ['350 g flour']],
  ['plurals of a count', [use('egg', 1), use('eggs', 2)], ['3 eggs']],
  ['g and kg', [use('potatoes', 500, 'g'), use('potato', 1, 'kg')], ['1.5 kg potatoes']],
  ['ml and l', [use('milk', 250, 'ml'), use('milk', 1, 'l')], ['1.25 l milk']],
  ['spoons and cups', [use('sugar', 4, 'tbsp'), use('sugar', 1, 'cup')], ['1.25 cup sugar']],
  ['words that are not units', [use('garlic', 1, 'clove'), use('garlic', 2, 'cloves')], ['3 cloves garlic']],
  ['no amount twice', [use('salt'), use('Salt')], ['salt']],
  ['scaled then added', [use('rice', 100, 'g', 1.5), use('rice', 100, 'g', 0.5)], ['200 g rice']],
  ['scaled alone', [use('butter', 100, 'g', 2)], ['200 g butter']],
])('merges %s', (_, uses, expected) => {
  expect(merged(...uses)).toEqual(expected);
});

test.each<[string, IngredientUse[]]>([
  ['a qualified name', [use('milk', 1, 'l'), use('coconut milk', 1, 'l')]],
  ['a different onion', [use('onion', 1), use('spring onion', 1)]],
  ['mass with volume', [use('flour', 200, 'g'), use('flour', 1, 'cup')]],
  ['metric with US', [use('milk', 200, 'ml'), use('milk', 1, 'cup')]],
  ['no amount with an amount', [use('pepper'), use('peppers', 2)]],
  ['a count with a measure', [use('lemon', 1), use('lemon', 30, 'ml')]],
  ['different pack words', [use('tomatoes', 1, 'can'), use('tomatoes', 1, 'bunch')]],
  ['names that are only punctuation', [use('?', 1), use('!', 1)]],
])('keeps %s apart', (_, uses) => {
  expect(merged(...uses)).toHaveLength(2);
});

test('ranges add low to low and high to high', () => {
  const range: IngredientUse = { name: 'apple', quantity: { value: 2, maxValue: 3 }, unitText: null, factor: 1 };
  expect(merged(range, use('apples', 1))).toEqual(['3 4 apples']);
});

test('a single unscaled amount is left exactly as written', () => {
  expect(mergeIngredients([use('oil', 0.3333, 'cup')])[0]?.quantity).toEqual({ value: 0.3333 });
});
