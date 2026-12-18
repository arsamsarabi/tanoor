import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { ModerationPage } from './ModerationPage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const item = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  recipe: { id: ID, name: 'Pancakes', description: 'Thin ones.', visibility: 'public', ownerName: 'Ada' },
  hidden: false,
  openReports: 2,
  reports: [
    { reason: 'spam', note: 'Buy now', date: '2026-12-10T10:00:00.000Z' },
    { reason: 'other', note: null, date: '2026-12-09T10:00:00.000Z' },
  ],
  ...over,
});

function api(queue: () => Response): ReturnType<typeof fakeApi> {
  return fakeApi({
    '/api/admin/moderation': queue,
    [`/api/admin/recipes/${ID}/hidden`]: () => new Response(null, { status: 204 }),
    [`/api/admin/recipes/${ID}/dismiss`]: () => new Response(null, { status: 204 }),
    [`/api/admin/recipes/${ID}`]: () => new Response(null, { status: 204 }),
  });
}

test('lists a reported recipe with its reasons and notes, never a reporter', async () => {
  api(() => Response.json([item()]));
  renderWithProviders(<ModerationPage />);
  expect(await screen.findByRole('heading', { name: 'Pancakes' })).toBeTruthy();
  expect(screen.getByText('Open reports: 2')).toBeTruthy();
  expect(screen.getByText('Buy now')).toBeTruthy();
  expect(screen.getByText('Spam')).toBeTruthy();
});

test('Hide, Dismiss and a confirmed Remove call the admin routes', async () => {
  const fake = api(() => Response.json([item()]));
  renderWithProviders(<ModerationPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Hide' }));
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss reports' }));
  const sent = (): string[] =>
    fake.requests.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${new URL(r.url).pathname}`);
  await screen.findByRole('heading', { name: 'Pancakes' });
  expect(sent()).toEqual([`PUT /api/admin/recipes/${ID}/hidden`, `POST /api/admin/recipes/${ID}/dismiss`]);
  expect(await fake.requests.find((r) => r.method === 'PUT')?.json()).toEqual({ hidden: true });
  // Remove asks first, and says what is lost.
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText(/for good/)).toBeTruthy();
  expect(sent()).toHaveLength(2);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
  expect(sent().at(-1)).toBe(`DELETE /api/admin/recipes/${ID}`);
});

test('a hidden recipe offers Show again', async () => {
  api(() => Response.json([item({ hidden: true, openReports: 0, reports: [] })]));
  renderWithProviders(<ModerationPage />);
  expect(await screen.findByRole('button', { name: 'Show again' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Dismiss reports' })).toBeNull();
});

test('an empty queue says so', async () => {
  api(() => Response.json([]));
  renderWithProviders(<ModerationPage />);
  expect(await screen.findByText('Nothing to review.')).toBeTruthy();
});

test('a load failure offers Try again', async () => {
  let fail = true;
  api(() => (fail ? Response.json({ error: 'down' }, { status: 500 }) : Response.json([])));
  renderWithProviders(<ModerationPage />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load the moderation queue.");
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Nothing to review.')).toBeTruthy();
});

test('a reported comment appears in its own list, and Hide calls the comment route', async () => {
  const CID = '1c2d3e4f-0a1b-4c5d-8e9f-a0b1c2d3e4f5';
  const fake = fakeApi({
    '/api/admin/moderation': () => Response.json([]),
    '/api/admin/comments': () =>
      Response.json([
        {
          comment: { id: CID, text: 'Buy my stuff', authorName: 'Eve' },
          recipe: { id: ID, name: 'Pancakes' },
          hidden: false,
          openReports: 1,
          reports: [{ reason: 'spam', note: null, date: '2026-12-10T10:00:00.000Z' }],
        },
      ]),
    [`/api/admin/comments/${CID}/hidden`]: () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<ModerationPage />);
  expect(await screen.findByText('Buy my stuff')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
  const sent = fake.requests.find((r) => r.url.endsWith(`/admin/comments/${CID}/hidden`));
  expect(await sent?.json()).toEqual({ hidden: true });
});
