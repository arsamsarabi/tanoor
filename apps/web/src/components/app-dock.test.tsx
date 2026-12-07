import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/testing';
import { AppDock } from './app-dock';

test('the dock is a labelled nav whose links mark the current page', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes' });
  const nav = await screen.findByRole('navigation', { name: 'Main' });
  const library = screen.getByRole('link', { name: 'Library' });
  const create = screen.getByRole('link', { name: 'New' });
  expect(nav.contains(library) && nav.contains(create)).toBe(true);
  expect(library.getAttribute('href')).toBe('/recipes');
  expect(library.getAttribute('aria-current')).toBe('page');
  expect(create.getAttribute('href')).toBe('/recipes/new');
  expect(create.getAttribute('aria-current')).toBeNull();
});

test('on New, only New is current', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes/new' });
  expect((await screen.findByRole('link', { name: 'New' })).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Library' }).getAttribute('aria-current')).toBeNull();
});

test('every dock item is reachable with Tab', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes' });
  await screen.findByRole('navigation', { name: 'Main' });
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Library' }));
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'New' }));
});
