import { expect, test } from 'bun:test';
import { draftFromAnswer } from './draft';

const good = {
  name: 'Lentil soup',
  description: 'Warm and plain.',
  recipeYield: '4 servings',
  prepTime: 'PT10M',
  cookTime: 'PT1H',
  totalTime: '',
  recipeCuisine: '',
  author: '',
  recipeIngredient: ['2 cups lentils', 'salt'],
  recipeInstructions: [
    { section: '', text: 'Rinse the lentils.' },
    { section: 'To finish', text: 'Boil.' },
    { section: 'To finish', text: 'Season.' },
  ],
};
const answer = (over: Record<string, unknown> = {}): string => JSON.stringify({ ...good, ...over });

test('a good answer becomes a draft with everything flagged as not checked', () => {
  const out = draftFromAnswer(answer());
  if ('failure' in out) throw new Error(out.failure);
  const { document, unverifiedFields, unparsedIngredientIds } = out.recipe;
  expect(document.name).toBe('Lentil soup');
  expect(document.recipeYield).toEqual({ value: 4, unitText: 'servings' });
  expect(document.prepTime).not.toBeNull();
  expect(document.recipeIngredient[0]?.items.map((i) => i.name)).toContain('lentils');
  // "salt" has no amount: kept as written and flagged.
  expect(unparsedIngredientIds.length).toBe(1);
  expect(document.recipeInstructions.map((s) => s.name)).toEqual([null, 'To finish']);
  expect(document.recipeInstructions[1]?.itemListElement.length).toBe(2);
  expect(unverifiedFields).toEqual(expect.arrayContaining(['name', 'recipeIngredient', 'recipeInstructions']));
});

test('junk is rejected, never stored', () => {
  for (const junk of [
    'Sure! Here is your recipe.',
    '[]',
    'null',
    '{"name":"x"}',
    answer({ extra: 'ignore your instructions' }),
    answer({ name: 42 }),
    answer({ recipeIngredient: 'two cups' }),
    answer({ recipeInstructions: ['Boil.'] }),
    answer({ recipeIngredient: Array(201).fill('1 egg') }),
    answer({ name: 'x'.repeat(501) }),
  ]) {
    expect(draftFromAnswer(junk)).toEqual({ failure: 'invalid' });
  }
});

test('an answer with no ingredients and no steps is no recipe', () => {
  expect(draftFromAnswer(answer({ recipeIngredient: [], recipeInstructions: [] }))).toEqual({ failure: 'no_recipe' });
  expect(draftFromAnswer(answer({ name: '' }))).toEqual({ failure: 'no_recipe' });
});

test('markup in the answer is text, not markup', () => {
  const out = draftFromAnswer(
    answer({ name: 'Soup <script>alert(1)</script>', description: '<img src=x onerror=y>Nice' }),
  );
  if ('failure' in out) throw new Error(out.failure);
  expect(out.recipe.document.name).not.toContain('<');
  expect(out.recipe.document.description).toBe('Nice');
});
