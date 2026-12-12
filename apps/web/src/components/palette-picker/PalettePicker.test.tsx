import { afterEach, expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/testing';
import { PalettePicker } from './PalettePicker';

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});

test('palettes sit under Light and Dark headings, and choosing one saves and applies it', async () => {
  renderWithProviders(<PalettePicker />);
  const dark = await screen.findByRole('region', { name: 'Dark' });
  expect(within(screen.getByRole('region', { name: 'Light' })).getAllByRole('radio')).toHaveLength(5);
  expect(within(dark).getAllByRole('radio')).toHaveLength(5);

  await userEvent.click(within(dark).getByRole('radio', { name: 'Gruvbox' }));
  expect(document.documentElement.dataset.palette).toBe('gruvbox-dark');
  expect(localStorage.getItem('tanoor-palette')).toBe('gruvbox-dark');
  expect(within(dark).getByRole('radio', { name: 'Gruvbox' }).getAttribute('aria-checked')).toBe('true');
});
