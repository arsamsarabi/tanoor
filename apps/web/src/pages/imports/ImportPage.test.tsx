import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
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

test('Import with AI is hidden unless the instance has it on', async () => {
  fakeApi({ '/api/imports': () => Response.json([]), '/api/instance': () => Response.json(instanceBody()) });
  renderWithProviders(<ImportPage />);
  expect(await screen.findByText('Nothing imported yet.')).toBeTruthy();
  expect(screen.queryByText('Import with AI')).toBeNull();
});

test('Import with AI sends pasted text, warns it can be wrong, and opens the draft', async () => {
  let sent: unknown;
  fakeApi({
    '/api/imports': () => Response.json([]),
    '/api/instance': () => Response.json(instanceBody({ aiImport: true })),
    '/api/imports/ai': async (req: Request) => {
      sent = await req.json();
      return Response.json({ recipeId: 'abc', recipeName: 'Soup' }, { status: 201 });
    },
  });
  const { router } = renderWithProviders(<ImportPage />);
  expect(await screen.findByText('Import with AI')).toBeTruthy();
  expect(screen.getByText(/can get quantities, times and steps wrong/)).toBeTruthy();
  await userEvent.type(screen.getByLabelText('Paste a recipe, or describe a dish'), 'Lentil soup');
  await userEvent.click(screen.getByRole('button', { name: 'Make a draft' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes/abc'));
  expect(sent).toEqual({ kind: 'text', text: 'Lentil soup' });
});

test('Import with AI says so when the AI service is down', async () => {
  fakeApi({
    '/api/imports': () => Response.json([]),
    '/api/instance': () => Response.json(instanceBody({ aiImport: true })),
    '/api/imports/ai': () => Response.json({ error: 'x' }, { status: 502 }),
  });
  renderWithProviders(<ImportPage />);
  await userEvent.type(await screen.findByLabelText('Paste a recipe, or describe a dish'), 'Soup');
  await userEvent.click(screen.getByRole('button', { name: 'Make a draft' }));
  expect(await screen.findByText("AI import isn't available right now. Try again later.")).toBeTruthy();
});
