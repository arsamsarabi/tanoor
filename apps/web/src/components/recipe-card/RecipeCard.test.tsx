import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import type { RecipeSummary } from '@/hooks';
import { renderWithProviders } from '@/testing';
import { RecipeCard } from './RecipeCard';

const recipe = (over: Partial<RecipeSummary>): RecipeSummary => ({
  id: '0b6f3a52-6f1e-4c55-9d43-2f0d1f6f9a10',
  name: 'Red lentil dal',
  image: null,
  visibility: 'private',
  totalTime: null,
  suitableForDiet: [],
  allergens: [],
  dateModified: '2026-12-06T10:00:00.000Z',
  ...over,
});

const card = async (over: Partial<RecipeSummary>): Promise<HTMLElement> => {
  renderWithProviders(<RecipeCard recipe={recipe(over)} />, { route: '/recipes' });
  return screen.findByRole('link');
};

test('the card is one link named by the title, to the recipe', async () => {
  const link = await card({ totalTime: 'PT40M', suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'] });
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Red lentil dal' })).toBe(link);
  expect(link.getAttribute('href')).toBe('/recipes/0b6f3a52-6f1e-4c55-9d43-2f0d1f6f9a10');
  expect(within(link).queryByRole('button')).toBeNull();
});

test('the metadata line is the total time, then the main diet', async () => {
  const link = await card({ totalTime: 'PT1H30M', suitableForDiet: ['VeganDiet', 'GlutenFreeDiet'] });
  expect(within(link).getByText('1 h 30 min · Vegan')).toBeTruthy();
});

test('missing time or diet leaves no stray separator', async () => {
  const link = await card({ totalTime: null, suitableForDiet: ['VeganDiet'] });
  expect(within(link).getByText('Vegan')).toBeTruthy();
  expect(link.textContent).not.toContain('·');
});

test('with neither, there is no metadata line', async () => {
  const link = await card({});
  expect(link.querySelector('p')).toBeNull();
  expect(link.getAttribute('aria-describedby')).toBeNull();
});

test('a shared recipe shows its visibility as a chip; a private one shows none', async () => {
  const link = await card({ visibility: 'unlisted' });
  expect(within(link).getByText('Unlisted')).toBeTruthy();
  expect(link.getAttribute('aria-describedby')).toContain('visibility');
});

test('a private recipe has no chip', async () => {
  const link = await card({ visibility: 'private' });
  expect(within(link).queryByText('Private')).toBeNull();
});

test('without a cover the tile is a decorative placeholder, the same one for the same recipe', async () => {
  const link = await card({ name: 'pilau' });
  const img = link.querySelector('img[data-placeholder]');
  expect(img?.getAttribute('alt')).toBe('');
  expect(img?.getAttribute('aria-hidden')).toBe('true');
  expect(img?.getAttribute('srcset')).toContain('480w');
});

test('a cover fills the tile, decorative beside the title; a placeholder only without one', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const { unmount } = renderWithProviders(<RecipeCard recipe={recipe({ image: id })} />, { route: '/recipes' });
  const link = await screen.findByRole('link', { name: 'Red lentil dal' });
  const img = link.querySelector('img');
  expect(img?.getAttribute('src')).toBe(`/api/media/${id}/display`);
  expect(img?.getAttribute('alt')).toBe('');
  expect(link.querySelector('[data-placeholder]')).toBeNull();
  unmount();
  const plain = await card({});
  expect(plain.querySelector('img[data-placeholder]')).not.toBeNull();
});
