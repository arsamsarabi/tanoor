import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '@/testing';
import { StyleguidePage } from './StyleguidePage';

test('the styleguide renders its title and the recipe card samples', async () => {
  renderWithProviders(<StyleguidePage />, { route: '/styleguide' });
  expect(await screen.findByRole('heading', { level: 1, name: 'Styleguide' })).toBeTruthy();
  const section = screen.getByRole('heading', { level: 2, name: 'Recipe card' }).parentElement as HTMLElement;
  expect(within(section).getAllByRole('link')).toHaveLength(3);
});
