import { expect, test } from 'bun:test';
import { emptyDocument, isSound } from './recipe';

test('isSound refuses a number JSON cannot hold', () => {
  const document = emptyDocument('Soup');
  expect(isSound(document)).toBe(true);
  expect(isSound({ ...document, recipeYield: { value: Number.POSITIVE_INFINITY, unitText: 'servings' } })).toBe(false);
});
