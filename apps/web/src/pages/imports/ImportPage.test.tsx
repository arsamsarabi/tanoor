import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { ImportPage } from './ImportPage';

const item = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10',
  url: 'https://example.com/soup',
  state: 'pending',
  failure: null,
  recipeId: null,
  recipeName: null,
  dateCreated: '2026-12-13T10:00:00.000Z',
  ...over,
});

test('starting an import opens the draft once it is ready', async () => {
  let started = false;
  fakeApi({
    '/api/imports': (req: Request) => {
      if (req.method === 'POST') {
        started = true;
        return Response.json(item(), { status: 202 });
      }
      return Response.json(started ? [item({ state: 'ready', recipeId: 'abc', recipeName: 'Soup' })] : []);
    },
  });
  const { router } = renderWithProviders(<ImportPage />);
  expect(await screen.findByText('Nothing imported yet.')).toBeTruthy();
  await userEvent.type(screen.getByLabelText('Recipe or video link'), 'https://example.com/soup');
  await userEvent.click(screen.getByRole('button', { name: 'Import' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes/abc'));
});

test('a failed import says why and offers to write it yourself with the link kept', async () => {
  fakeApi({ '/api/imports': () => Response.json([item({ state: 'failed', failure: 'no_recipe' })]) });
  renderWithProviders(<ImportPage />);
  expect(await screen.findByText('That page has no recipe Tanoor can read.')).toBeTruthy();
  const link = screen.getByRole('link', { name: 'Write it yourself' });
  expect(link.getAttribute('href')).toContain('/recipes/new?source=');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a list that will not load offers a retry', async () => {
  fakeApi({ '/api/imports': () => Response.json({ error: 'boom' }, { status: 500 }) });
  renderWithProviders(<ImportPage />);
  expect(await screen.findByText("Couldn't load your imports.")).toBeTruthy();
});
