import { expect, test } from 'bun:test';
import { newIngredient, newSection } from './draft';
import { addIngredients, parseIngredientLine, parseIngredientList } from './paste';

const f = (s: string) => {
  const i = parseIngredientLine(s);
  return i && [i.quantity.text, i.unitText, i.name, i.preparation, i.optional];
};

test('splits amount, unit, name and preparation', () => {
  expect(f('2 cups basmati rice, rinsed and soaked')).toEqual([
    '2',
    'cups',
    'basmati rice',
    'rinsed and soaked',
    false,
  ]);
  expect(f('1 1/2 tbsp butter')).toEqual(['1 1/2', 'tbsp', 'butter', '', false]);
  expect(f('½ tsp saffron threads, ground')).toEqual(['½', 'tsp', 'saffron threads', 'ground', false]);
  expect(f('2-3 cloves of garlic')).toEqual(['2-3', 'cloves', 'garlic', '', false]);
  expect(f('1½ cups milk')).toEqual(['1½', 'cups', 'milk', '', false]);
});

test('no amount or no known unit keeps the words in the name', () => {
  expect(f('salt to taste')).toEqual(['', '', 'salt to taste', '', false]);
  expect(f('1 orange, peel cut into slivers')).toEqual(['1', '', 'orange', 'peel cut into slivers', false]);
  expect(f('3 large eggs')).toEqual(['3', '', 'large eggs', '', false]);
});

test('bullets are dropped and optional is read from either part', () => {
  expect(f('- ¼ cup almonds (optional)')).toEqual(['¼', 'cup', 'almonds', '', true]);
  expect(f('* 1 onion, diced, optional')).toEqual(['1', '', 'onion', 'diced', true]);
});

test('blank lines are skipped and each ingredient gets its own id', () => {
  const list = parseIngredientList('1 cup rice\n\n  \n2 eggs\r\n');
  expect(list.map((i) => i.name)).toEqual(['rice', 'eggs']);
  expect(new Set(list.map((i) => i.id)).size).toBe(2);
});

test('pasted lines replace a lone empty starter line, and are appended otherwise', () => {
  const section = newSection(newIngredient());
  const added = parseIngredientList('1 cup rice\n2 eggs');
  expect(addIngredients([section], section.key, added)[0]?.items.map((i) => i.name)).toEqual(['rice', 'eggs']);
  const filled = { ...section, items: [{ ...newIngredient(), name: 'salt' }] };
  expect(addIngredients([filled], section.key, added)[0]?.items.map((i) => i.name)).toEqual(['salt', 'rice', 'eggs']);
});
