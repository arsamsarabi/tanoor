import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/testing';
import { SectionTabs } from './section-tabs';

test('the current tab is marked, whatever filters are in the address', async () => {
  renderWithProviders(<SectionTabs section="library" />, { route: '/recipes?q=soup' });
  const recipes = await screen.findByRole('link', { name: 'Recipes' });
  expect(recipes.getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Collections' }).getAttribute('aria-current')).toBeNull();
});
