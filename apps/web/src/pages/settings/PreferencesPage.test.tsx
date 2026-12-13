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

test('Match this device is the default, and choosing it again forgets the palette', async () => {
  renderWithProviders(<PreferencesPage />);
  const system = await screen.findByRole('radio', { name: 'Match this device' });
  expect(system.getAttribute('aria-checked')).toBe('true');
  await userEvent.click(within(screen.getByRole('region', { name: 'Light' })).getByRole('radio', { name: 'Gruvbox' }));
  expect(system.getAttribute('aria-checked')).toBe('false');
  await userEvent.click(system);
  expect(system.getAttribute('aria-checked')).toBe('true');
  expect(localStorage.getItem('tanoor-palette')).toBeNull();
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});
