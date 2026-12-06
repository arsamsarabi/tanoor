import { expect, test } from 'bun:test';
import type { RecipeDocument } from './document';
import { adaptationOf } from './lineage';

const document: RecipeDocument = {
  name: 'Bread',
  description: 'Crusty',
  image: 'cover-1',
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: 'i1',
          name: 'flour',
          quantity: { value: 500 },
          unitText: 'g',
          preparation: null,
          optional: false,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [{ name: null, itemListElement: [{ id: 's1', text: 'Bake.' }] }],
  recipeYield: null,
  prepTime: 'PT10M',
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: ['VeganDiet'],
  allergens: ['cereals_containing_gluten'],
  difficulty: 'easy',
  notes: null,
  citation: null,
  additionalProperty: [{ name: 'Oven', value: '220C' }],
};

test('an adaptation copies everything except the cover and shares nothing mutable', () => {
  const copy = adaptationOf({ id: 'r1', versionId: 'v1', document });
  expect(copy.document).toEqual({ ...document, image: null });
  expect(copy.parentRecipeId).toBe('r1');
  expect(copy.adaptedFromVersionId).toBe('v1');
  copy.document.suitableForDiet.push('HalalDiet');
  copy.document.recipeIngredient[0]?.items[0]?.alternatives.push({
    name: 'x',
    quantity: null,
    unitText: null,
    preparation: null,
  });
  expect(document.suitableForDiet).toEqual(['VeganDiet']);
  expect(document.recipeIngredient[0]?.items[0]?.alternatives).toEqual([]);
  expect(document.image).toBe('cover-1');
});
