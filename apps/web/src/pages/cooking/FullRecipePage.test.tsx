import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { FullRecipePage } from './FullRecipePage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const FLOUR = 'item-flour';
const step = (id: string, text: string): Record<string, unknown> => ({ id, text, image: null });

const recipe = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID,
  name: 'Pancakes',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: FLOUR,
          name: 'flour',
          quantity: { value: 1.5 },
          unitText: 'cups',
          preparation: 'sifted',
          optional: false,
          alternatives: [{ name: 'oat flour', quantity: { value: 2 }, unitText: 'cups', preparation: null }],
        },
        {
          id: 'item-salt',
          name: 'salt',
          quantity: null,
          unitText: null,
          preparation: null,
          optional: true,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [
    { name: null, itemListElement: [step('s1', 'Whisk the batter.'), step('s2', 'Rest it for 10 minutes.')] },
    { name: 'Cooking', itemListElement: [step('s3', 'Fry each side.')] },
  ],
  recipeYield: { value: 4, unitText: 'pancakes' },
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
  author: { name: 'Ada' },
  visibility: 'private',
  version: 1,
  isOwner: true,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
  ...over,
});

test('the whole method and the ingredients show together, and a step can be marked as where you are', async () => {
  fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/instance': () => Response.json(instanceBody({ defaultMeasurement: 'as_authored' })),
    [`/api/recipes/${ID}`]: () => Response.json(recipe({ image: 'cover-1' })),
  });
  renderWithProviders(<FullRecipePage recipeId={ID} />);
  const method = await screen.findByRole('region', { name: 'Method' });
  for (const text of ['Whisk the batter.', 'Rest it for 10 minutes.', 'Fry each side.']) {
    expect(within(method).getByText(text)).toBeDefined();
  }
  expect(within(method).getByText('Cooking')).toBeDefined();
  const ingredients = within(screen.getByRole('region', { name: 'Ingredients' }));
  expect(ingredients.getByText('flour')).toBeDefined();
  expect(ingredients.getByRole('img', { name: /Pancakes/ })).toBeDefined();

  const second = within(method).getByRole('button', { name: "I'm on step 2" });
  await userEvent.click(second);
  expect(second.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('link', { name: 'Step by step' }).getAttribute('href')).toContain('step=2');
  await userEvent.click(second);
  expect(second.getAttribute('aria-pressed')).toBe('false');
});

test('a recipe that cannot be read says so', async () => {
  fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/instance': () => Response.json(instanceBody()),
    [`/api/recipes/${ID}`]: () => jsonError(404, 'NOT_FOUND'),
  });
  renderWithProviders(<FullRecipePage recipeId={ID} />);
  expect(await screen.findByText("This recipe doesn't exist, or it isn't shared with you.")).toBeDefined();
});
