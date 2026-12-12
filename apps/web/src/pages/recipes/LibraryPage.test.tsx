import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { LibraryPage } from './LibraryPage';

const summary = (name: string, visibility: string): Record<string, unknown> => ({
  id: crypto.randomUUID(),
  name,
  image: null,
  visibility,
  totalTime: null,
  suitableForDiet: [],
  allergens: [],
  dateModified: '2026-12-06T10:00:00.000Z',
});

test('shows my recipes as a grid of card links, with no page-level New recipe button', async () => {
  fakeApi({ '/api/recipes': () => Response.json([summary('Pilau', 'private'), summary('Dal', 'public')]) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(2);
  // Private is the default and shows no chip; a shared recipe does.
  expect(within(items[0] as HTMLElement).getByRole('link', { name: 'Pilau' })).toBeTruthy();
  expect(within(items[0] as HTMLElement).queryByText('Private')).toBeNull();
  expect(within(items[1] as HTMLElement).getByRole('link', { name: 'Dal', description: /Public/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'New recipe' })).toBeNull();
  expect(screen.getByRole('heading', { level: 1, name: 'My recipes' })).toBeTruthy();
});

test('an empty library shows the empty state with a New recipe action', async () => {
  fakeApi({ '/api/recipes': () => Response.json([]) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const empty = (await screen.findByText('No recipes yet. Add your first one.')).parentElement as HTMLElement;
  expect(within(empty).getByRole('link', { name: 'New recipe' }).getAttribute('href')).toBe('/recipes/new');
});

test('loading shows a skeleton, not Loading… text', async () => {
  fakeApi({ '/api/recipes': () => new Promise<Response>(() => undefined) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const status = await screen.findByRole('status');
  // The words are for screen readers only; sighted cooks see placeholder rows shaped like the list.
  expect(status.className).toContain('sr-only');
  expect(status.parentElement?.getAttribute('aria-busy')).toBe('true');
  expect(document.querySelector('[data-slot="content-skeleton"]')?.getAttribute('aria-hidden')).toBe('true');
});

test('a load failure shows an alert with Try again', async () => {
  let fail = true;
  fakeApi({
    '/api/recipes': () =>
      fail ? Response.json({ error: 'down' }, { status: 500 }) : Response.json([summary('Dal', 'unlisted')]),
  });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your recipes.");
  expect(document.activeElement).toBe(screen.getByRole('alert'));
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Unlisted')).toBeTruthy();
});
