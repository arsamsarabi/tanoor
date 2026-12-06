import { expect, test } from 'bun:test';
import { ALLERGENS, DIFFICULTIES, RESTRICTED_DIETS } from './vocabulary';

test('diets are the RestrictedDiet values without the health claims', () => {
  expect([...RESTRICTED_DIETS].sort() as string[]).toEqual(
    ['GlutenFreeDiet', 'HalalDiet', 'HinduDiet', 'KosherDiet', 'LowLactoseDiet', 'VeganDiet', 'VegetarianDiet'].sort(),
  );
});

test('allergens are the 14 UK/EU ones', () => {
  expect([...ALLERGENS].sort() as string[]).toEqual(
    [
      'celery',
      'cereals_containing_gluten',
      'crustaceans',
      'eggs',
      'fish',
      'lupin',
      'milk',
      'molluscs',
      'mustard',
      'tree_nuts',
      'peanuts',
      'sesame',
      'soya',
      'sulphites',
    ].sort(),
  );
});

test('difficulty is easy, medium or hard', () => {
  expect([...DIFFICULTIES]).toEqual(['easy', 'medium', 'hard']);
});
