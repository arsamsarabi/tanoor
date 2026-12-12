import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/testing';
import { HomePage } from './HomePage';

test('shows the app name and tagline, with Sign in as the main action and Create an account beside it', async () => {
  renderWithProviders(<HomePage />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Tanoor' })).toBeDefined();
  expect(screen.getByText('Your recipes, ready to cook.')).toBeDefined();
  const signIn = screen.getByRole('link', { name: 'Sign in' });
  expect(signIn.getAttribute('href')).toBe('/sign-in');
  expect(signIn.dataset.variant).toBe('default');
  expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/sign-up');
});
