import { expect, test } from 'bun:test';
import { act, screen, waitFor } from '@testing-library/react';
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
  expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('href')).toBe('/');
});

test('on Explore, only Explore is current', async () => {
  renderWithProviders(<AppDock />, { route: '/' });
  expect((await screen.findByRole('link', { name: 'Explore' })).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Library' }).getAttribute('aria-current')).toBeNull();
});

test('on New, only New is current', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes/new' });
  expect((await screen.findByRole('link', { name: 'New' })).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Library' }).getAttribute('aria-current')).toBeNull();
});

test.each(['/collections', '/settings/organisation', '/offline'])(
  'on %s, Library stays marked as the section, not as the page',
  async (route) => {
    renderWithProviders(<AppDock />, { route });
    expect((await screen.findByRole('link', { name: 'Library' })).getAttribute('aria-current')).toBe('true');
  },
);

test('Shopping is the current page on the lists', async () => {
  renderWithProviders(<AppDock />, { route: '/shopping' });
  expect((await screen.findByRole('link', { name: 'Shopping' })).getAttribute('aria-current')).toBe('page');
});

test('on one list, Shopping stays marked', async () => {
  renderWithProviders(<AppDock />, { route: '/shopping/abc' });
  expect((await screen.findByRole('link', { name: 'Shopping' })).getAttribute('aria-current')).toBe('true');
});

test('every dock item is reachable with Tab', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes' });
  await screen.findByRole('navigation', { name: 'Main' });
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Library' }));
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Explore' }));
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Shopping' }));
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Converter' }));
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'New' }));
});

test('keyboard focus shows the tile name; a tap focus does not, so it cannot stick', async () => {
  renderWithProviders(<AppDock />, { route: '/recipes' });
  await screen.findByRole('navigation', { name: 'Main' });
  await userEvent.tab();
  expect(screen.getByText('Library').getAttribute('aria-hidden')).toBe('true');

  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab(); // focus leaves the dock
  expect(screen.queryByText('New')).toBeNull();

  // happy-dom treats :focus-visible like :focus, so fake the browser's answer for a tap.
  const realMatches = Element.prototype.matches;
  Element.prototype.matches = function (this: Element, selector: string): boolean {
    return selector === ':focus-visible' ? false : realMatches.call(this, selector);
  } as typeof realMatches;
  try {
    act(() => screen.getByRole('link', { name: 'New' }).focus());
    expect(screen.queryByText('New')).toBeNull();
  } finally {
    Element.prototype.matches = realMatches;
  }
});

test('hovering a tile with a real pointer shows its name; the current page stays marked', async () => {
  // happy-dom answers no to every media query; a mouse answers yes to (hover: hover) and (pointer: fine).
  const realMatchMedia = window.matchMedia;
  window.matchMedia = ((media: string) => ({
    matches: true,
    media,
    addEventListener: (): void => undefined,
    removeEventListener: (): void => undefined,
  })) as unknown as typeof window.matchMedia;
  try {
    renderWithProviders(<AppDock />, { route: '/recipes' });
    const create = await screen.findByRole('link', { name: 'New' });
    await userEvent.hover(create);
    expect((await screen.findByText('New')).getAttribute('aria-hidden')).toBe('true');
    await userEvent.unhover(create);
    await waitFor(() => expect(screen.queryByText('New')).toBeNull());
    expect(screen.getByRole('link', { name: 'Library' }).getAttribute('aria-current')).toBe('page');
    expect(create.getAttribute('aria-current')).toBeNull();
  } finally {
    window.matchMedia = realMatchMedia;
  }
});
