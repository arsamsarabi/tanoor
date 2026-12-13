import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { LibraryPage } from './LibraryPage';

const page = (items: Record<string, unknown>[], nextOffset: number | null = null): Response =>
  Response.json({ items, nextOffset });

const summary = (name: string, visibility: string): Record<string, unknown> => ({
  id: crypto.randomUUID(),
  name,
  image: null,
  visibility,
  totalTime: null,
  suitableForDiet: [],
  allergens: [],
  author: { name: 'Ada' },
  isFavourite: false,
  dateModified: '2026-12-06T10:00:00.000Z',
});

test('shows my recipes as a grid of card links, with no page-level New recipe button', async () => {
  fakeApi({ '/api/recipes': () => page([summary('Pilau', 'private'), summary('Dal', 'public')]) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(2);
  // Private is the default and shows no chip; a shared recipe does.
  expect(within(items[0] as HTMLElement).getByRole('link', { name: 'Pilau' })).toBeTruthy();
  expect(within(items[0] as HTMLElement).queryByText('Private')).toBeNull();
  expect(within(items[1] as HTMLElement).getByRole('link', { name: 'Dal', description: /Public/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'New recipe' })).toBeNull();
  expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
});

test('an empty library offers import first, then writing a recipe', async () => {
  fakeApi({ '/api/recipes': () => page([]) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const empty = (await screen.findByRole('heading', { level: 2, name: 'Your recipes will live here' }))
    .parentElement as HTMLElement;
  expect(
    within(empty)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href')),
  ).toEqual(['/recipes/import', '/recipes/new']);
  expect(screen.queryByRole('searchbox')).toBeNull();
});

test('loading shows a skeleton, not Loading… text', async () => {
  fakeApi({ '/api/recipes': () => new Promise<Response>(() => undefined) });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  const status = (await screen.findAllByRole('status')).find((el) => el.className.includes('sr-only')) as HTMLElement;
  // The words are for screen readers only; sighted cooks see placeholder rows shaped like the list.
  expect(status.className).toContain('sr-only');
  expect(status.parentElement?.getAttribute('aria-busy')).toBe('true');
  expect(document.querySelector('[data-slot="content-skeleton"]')?.getAttribute('aria-hidden')).toBe('true');
});

test('a load failure shows an alert with Try again', async () => {
  let fail = true;
  fakeApi({
    '/api/recipes': () =>
      fail ? Response.json({ error: 'down' }, { status: 500 }) : page([summary('Dal', 'unlisted')]),
  });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your recipes.");
  expect(document.activeElement).toBe(screen.getByRole('alert'));
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Unlisted')).toBeTruthy();
});

test('the URL carries the filters to the API, and an empty result offers Clear all', async () => {
  const api = fakeApi({ '/api/recipes': () => page([]) });
  const { router } = renderWithProviders(<LibraryPage />, {
    route: '/recipes?diet=%5B%22VeganDiet%22%5D&maxMinutes=30&q=dal',
  });
  await screen.findByText('No recipes match these filters.');
  const query = new URL(api.requests[0]?.url ?? '').searchParams;
  expect(query.get('q')).toBe('dal');
  expect(query.get('maxMinutes')).toBe('30');
  expect(query.getAll('diet')).toEqual(['VeganDiet']);
  expect(screen.queryByText('Your recipes will live here')).toBeNull();
  await userEvent.click(
    within(screen.getByText('No recipes match these filters.').parentElement as HTMLElement).getByRole('button', {
      name: 'Clear all',
    }),
  );
  await waitFor(() => expect(router.state.location.search).toEqual({}));
});

test('Load more fetches the next page, appends it and moves focus to the first new recipe', async () => {
  const api = fakeApi({
    '/api/recipes': (req) =>
      new URL(req.url).searchParams.get('offset') === '24'
        ? page([summary('Dal', 'private')])
        : page([summary('Pilau', 'private')], 24),
  });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  expect(
    api.requests
      .filter((r) => new URL(r.url).pathname === '/api/recipes')
      .map((r) => new URL(r.url).searchParams.get('offset')),
  ).toEqual(['0', '24']);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Dal' })));
  expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  expect(screen.getByText('Recipes shown: 2').getAttribute('role')).toBe('status');
});

test('the heart favourites a recipe and the list refreshes', async () => {
  let favourite = false;
  const api = fakeApi({
    '/api/recipes': () => page([{ ...summary('Dal', 'private'), id: 'r1', isFavourite: favourite }]),
    '/api/recipes/r1/favourite': () => {
      favourite = true;
      return new Response(null, { status: 204 });
    },
  });
  renderWithProviders(<LibraryPage />, { route: '/recipes' });
  await userEvent.click(await screen.findByRole('button', { name: 'Add to favourites' }));
  expect(await screen.findByRole('button', { name: 'Remove from favourites' })).toBeTruthy();
  expect(api.requests.some((r) => r.method === 'PUT' && r.url.endsWith('/recipes/r1/favourite'))).toBe(true);
});
