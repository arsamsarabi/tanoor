import { expect, test } from 'bun:test';
import { ingredientNamesOf, parseSearchText, totalMinutes } from './search';

test('search text becomes plain lower-case words', () => {
  expect(parseSearchText('  Red Lentil  soup ')).toEqual(['red', 'lentil', 'soup']);
  expect(parseSearchText('crème brûlée')).toEqual(['crème', 'brûlée']);
  expect(parseSearchText('قورمه سبزی')).toEqual(['قورمه', 'سبزی']);
});

test('query syntax and SQL are inert', () => {
  expect(parseSearchText("'; drop table recipes; --")).toEqual(['drop', 'table', 'recipes']);
  expect(parseSearchText('a:* & b | !c <-> (d)')).toEqual(['a', 'b', 'c', 'd']);
  expect(parseSearchText('\\ % _ "')).toEqual([]);
  expect(parseSearchText('')).toEqual([]);
});

test('words and their length are capped', () => {
  expect(parseSearchText('a b c d e f g h i j')).toHaveLength(8);
  expect(parseSearchText('x'.repeat(100))[0]).toHaveLength(40);
});

test('ingredient names include alternatives', () => {
  const item = (name: string, alt: string[] = []) => ({
    id: name,
    name,
    quantity: null,
    unitText: null,
    preparation: null,
    optional: false,
    alternatives: alt.map((n) => ({ name: n, quantity: null, unitText: null, preparation: null })),
  });
  expect(ingredientNamesOf([{ name: null, items: [item('butter', ['ghee']), item('salt')] }])).toBe('butter ghee salt');
});

test('total minutes: the given total, else prep plus cook, else none', () => {
  expect(totalMinutes({ prepTime: 'PT10M', cookTime: 'PT20M', totalTime: null })).toBe(30);
  expect(totalMinutes({ prepTime: 'PT10M', cookTime: 'PT20M', totalTime: 'PT1H' })).toBe(60);
  expect(totalMinutes({ prepTime: null, cookTime: null, totalTime: null })).toBeNull();
});
