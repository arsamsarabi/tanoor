import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { ExplorePage } from './ExplorePage';

const recipe = (name: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: crypto.randomUUID(),
  name,
  image: null,
  visibility: 'public',
  totalTime: 'PT30M',
  suitableForDiet: [],
  allergens: [],
  author: { name: 'Ada Lovelace' },
  isFavourite: false,
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: '2026-12-06T10:00:00.000Z',
  favouriteCount: 0,
  adaptationCount: 0,
  ...over,
});
const page = (items: Record<string, unknown>[], nextOffset: number | null = null): Response =>
  Response.json({ items, nextOffset });
const signedIn = (): Response => Response.json({ user: { id: '1', name: 'Ada', emailVerified: true }, session: {} });

test('shows public recipes with their author; a visitor gets no heart', async () => {
  fakeApi({ '/api/explore': () => page([recipe('Pilau'), recipe('Dal')]), '/api/auth/get-session': signedOut });
  renderWithProviders(<ExplorePage />);
  expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  expect(screen.getByRole('heading', { level: 1, name: 'Explore' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Pilau', description: /By Ada Lovelace/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add to favourites' })).toBeNull();
});

test('a signed-in cook can heart a recipe', async () => {
  fakeApi({
    '/api/explore': () => page([recipe('Pilau', { id: 'r1' })]),
    '/api/auth/get-session': signedIn,
    '/api/recipes/r1/favourite': () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<ExplorePage />);
  expect(await screen.findByRole('button', { name: 'Add to favourites' })).toBeTruthy();
});

test('loading shows a skeleton', async () => {
  fakeApi({ '/api/explore': () => new Promise<Response>(() => undefined) });
  renderWithProviders(<ExplorePage />);
  await waitFor(() => expect(document.querySelector('[data-slot="content-skeleton"]')).not.toBeNull());
});

test('an empty Explore says so; an empty search offers Clear all', async () => {
  fakeApi({ '/api/explore': () => page([]) });
  const { unmount } = renderWithProviders(<ExplorePage />);
  expect(await screen.findByText(/No public recipes yet/)).toBeTruthy();
  unmount();
  renderWithProviders(<ExplorePage />, { route: '/?q=zzz' });
  expect(await screen.findByText('No recipes match these filters.')).toBeTruthy();
});

test('an empty Explore points a signed-in cook to their library and a visitor to sign in', async () => {
  fakeApi({ '/api/explore': () => page([]), '/api/auth/get-session': signedIn });
  const { unmount } = renderWithProviders(<ExplorePage />);
  expect((await screen.findByRole('link', { name: 'Go to your library' })).getAttribute('href')).toBe('/recipes');
  unmount();
  fakeApi({ '/api/explore': () => page([]), '/api/auth/get-session': signedOut });
  renderWithProviders(<ExplorePage />);
  expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in');
});

test('a failure shows Try again, which reloads', async () => {
  let fail = true;
  fakeApi({ '/api/explore': () => (fail ? jsonError(500, 'down') : page([recipe('Dal')])) });
  renderWithProviders(<ExplorePage />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load Explore.");
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Dal' })).toBeTruthy();
});

test('401 asks the visitor to sign in; 429 says to wait', async () => {
  fakeApi({ '/api/explore': () => Response.json({ error: 'Not signed in' }, { status: 401 }) });
  const { unmount } = renderWithProviders(<ExplorePage />);
  expect(await screen.findByText('Sign in to see Explore.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/sign-in');
  unmount();
  fakeApi({ '/api/explore': () => Response.json({ error: 'slow down' }, { status: 429 }) });
  renderWithProviders(<ExplorePage />);
  expect((await screen.findByRole('alert')).textContent).toContain('Too many requests');
});

test('the sort and filters come from the URL, and changing the sort sends it to the API', async () => {
  const api = fakeApi({ '/api/explore': () => page([recipe('Dal')]) });
  const { router } = renderWithProviders(<ExplorePage />, { route: '/?sort=adapted&diet=%5B%22VeganDiet%22%5D' });
  await screen.findByRole('link', { name: 'Dal' });
  const first = new URL(api.requests.find((r) => r.url.includes('/explore?'))?.url ?? '').searchParams;
  expect(first.get('sort')).toBe('adapted');
  expect(first.getAll('diet')).toEqual(['VeganDiet']);
  expect(screen.getByRole('combobox', { name: 'Sort by' }).textContent).toContain('Most remixed');
  await userEvent.click(screen.getByRole('combobox', { name: 'Sort by' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Newest' }));
  await waitFor(() => expect(router.state.location.search).toEqual({ diet: ['VeganDiet'] }));
  await waitFor(() => expect(api.requests.some((r) => !new URL(r.url).searchParams.has('sort'))).toBe(true));
});

test('Load more appends the next page', async () => {
  fakeApi({
    '/api/explore': (req) =>
      new URL(req.url).searchParams.get('offset') === '24' ? page([recipe('Dal')]) : page([recipe('Pilau')], 24),
  });
  renderWithProviders(<ExplorePage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
});

test('Show offers Following only with social on, saves the choice and sends it to the API', async () => {
  let saved = 'everyone';
  const api = fakeApi({
    '/api/explore': () => page([recipe('Dal')]),
    '/api/auth/get-session': signedIn,
    '/api/instance': () => Response.json(instanceBody({ social: true })),
    '/api/me/explore-show': async (req) => {
      if (req.method === 'PUT') saved = ((await req.json()) as { show: string }).show;
      return Response.json({ show: saved });
    },
  });
  renderWithProviders(<ExplorePage />);
  await screen.findByRole('link', { name: 'Dal' });
  await userEvent.click(screen.getByRole('combobox', { name: 'Show' }));
  expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
    'Everyone',
    'Following',
    'Hearted',
    'Remixes of mine',
  ]);
  await userEvent.click(screen.getByRole('option', { name: 'Hearted' }));
  await waitFor(() => expect(saved).toBe('hearted'));
  await waitFor(() =>
    expect(api.requests.some((r) => new URL(r.url).searchParams.get('show') === 'hearted')).toBe(true),
  );
});

test('Show hides Following with social off, and a visitor gets no Show at all', async () => {
  fakeApi({
    '/api/explore': () => page([recipe('Dal')]),
    '/api/auth/get-session': signedIn,
    '/api/instance': () => Response.json(instanceBody({ social: false })),
    '/api/me/explore-show': () => Response.json({ show: 'following' }),
  });
  const { unmount } = renderWithProviders(<ExplorePage />);
  await userEvent.click(await screen.findByRole('combobox', { name: 'Show' }));
  expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
    'Everyone',
    'Hearted',
    'Remixes of mine',
  ]);
  unmount();
  fakeApi({ '/api/explore': () => page([recipe('Dal')]), '/api/auth/get-session': signedOut });
  renderWithProviders(<ExplorePage />);
  await screen.findByRole('link', { name: 'Dal' });
  expect(screen.queryByRole('combobox', { name: 'Show' })).toBeNull();
});
