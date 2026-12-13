import { expect, test } from 'bun:test';
import { emptyDocument } from '../import/recipe';
import type { RecipeDocument } from './document';
import { canVerify, uncheckedAfterEdit } from './provenance';

const line = {
  id: 'a',
  name: 'salt',
  quantity: null,
  unitText: null,
  preparation: null,
  optional: false,
  alternatives: [],
};
const doc: RecipeDocument = {
  ...emptyDocument('Soup'),
  recipeIngredient: [{ name: null, items: [line, { ...line, id: 'b', name: 'pepper' }] }],
};
const was = {
  unverifiedFields: ['name', 'recipeIngredient'] as (keyof RecipeDocument)[],
  unparsedIngredientIds: ['a', 'b'],
};

test('a changed field and a changed or removed line stop being unchecked', () => {
  const after = { ...doc, recipeIngredient: [{ name: null, items: [line] }] };
  expect(uncheckedAfterEdit(was, doc, after, ['recipeIngredient'])).toEqual({
    unverifiedFields: ['name'],
    unparsedIngredientIds: ['a'],
  });
});

test('canVerify needs an ingredient and a step', () => {
  expect(canVerify(doc)).toBe(false);
  const step = [{ name: null, itemListElement: [{ id: 's', text: 'Boil.', image: null }] }];
  expect(canVerify({ ...doc, recipeInstructions: step })).toBe(true);
});
