import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/testing';
import { PreferencesPage } from './PreferencesPage';

test('choosing a dark palette switches it at once and keeps it for this browser', async () => {
  renderWithProviders(<PreferencesPage />);
  const dark = await screen.findByRole('region', { name: 'Dark' });
  await userEvent.click(within(dark).getByRole('radio', { name: 'Ember' }));
  expect(document.documentElement.dataset.palette).toBe('ember-dark');
  expect(localStorage.getItem('tanoor-palette')).toBe('ember-dark');
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});

test('until one is picked the showing palette is checked and nothing is saved; picking it saves it', async () => {
  renderWithProviders(<PreferencesPage />);
  const citron = within(await screen.findByRole('region', { name: 'Light' })).getByRole('radio', { name: 'Citron' });
  expect(citron.getAttribute('aria-checked')).toBe('true');
  expect(localStorage.getItem('tanoor-palette')).toBeNull();
  await userEvent.click(citron);
  expect(localStorage.getItem('tanoor-palette')).toBe('citron-light');
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});

test('search narrows the themes by name, ignoring accents, and says when none match', async () => {
  renderWithProviders(<PreferencesPage />);
  const search = await screen.findByRole('searchbox', { name: 'Search themes' });
  await userEvent.type(search, 'frappe');
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(screen.getAllByRole('radio', { name: 'Frappé' })).toHaveLength(2);
  await userEvent.type(search, 'x');
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByRole('status').textContent).toBe('No themes match.');
});
