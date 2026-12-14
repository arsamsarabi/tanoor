import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { CollectionPage } from './CollectionPage';
import { CollectionsPage } from './CollectionsPage';

const K1 = '33333333-3333-4333-8333-333333333333';
const list = [{ id: K1, name: 'Weeknights', recipeCount: 2 }];

test('lists collections with counts and links to each', async () => {
  fakeApi({ '/api/collections': () => Response.json(list) });
  renderWithProviders(<CollectionsPage />, { route: '/collections' });
  const link = await screen.findByRole('link', { name: 'Weeknights' });
  expect(link.getAttribute('href')).toBe(`/collections/${K1}`);
  expect(screen.getByText('2 recipes')).toBeTruthy();
});

test('empty, loading and error states', async () => {
  fakeApi({ '/api/collections': () => Response.json([]) });
  const first = renderWithProviders(<CollectionsPage />, { route: '/collections' });
  expect(await screen.findByRole('heading', { level: 2, name: 'No collections yet' })).toBeTruthy();
  first.unmount();
  fakeApi({ '/api/collections': () => new Promise<Response>(() => undefined) });
  const second = renderWithProviders(<CollectionsPage />, { route: '/collections' });
  expect(await screen.findAllByRole('status')).not.toHaveLength(0);
  second.unmount();
  fakeApi({ '/api/collections': () => jsonError(500, 'down') });
  renderWithProviders(<CollectionsPage />, { route: '/collections' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your collections.");
});

test('a duplicate name on create is a field error', async () => {
  fakeApi({
    '/api/collections': (req: Request) => (req.method === 'POST' ? jsonError(409, 'dup') : Response.json(list)),
  });
  renderWithProviders(<CollectionsPage />, { route: '/collections' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Collection name' }), 'Weeknights');
  await userEvent.click(screen.getByRole('button', { name: 'Add collection' }));
  expect(await screen.findByText('You already have a collection with this name.')).toBeTruthy();
});

test('delete asks first, says recipes stay, then deletes', async () => {
  const fake = fakeApi({
    '/api/collections': () => Response.json(list),
    [`/api/collections/${K1}`]: () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<CollectionsPage />, { route: '/collections' });
  await userEvent.click(await screen.findByRole('button', { name: 'Delete Weeknights' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText(/Your recipes stay/)).toBeTruthy();
  expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(true));
});

test('a collection page shows its title and recipes; 404 shows not found', async () => {
  fakeApi({
    '/api/collections': () => Response.json(list),
    [`/api/collections/${K1}`]: () => Response.json({ ...list[0], isOwner: true, permissionType: 'WritePermission' }),
    [`/api/collections/${K1}/recipes`]: () =>
      Response.json({
        items: [
          {
            id: crypto.randomUUID(),
            name: 'Dal',
            image: null,
            visibility: 'private',
            totalTime: null,
            suitableForDiet: [],
            allergens: [],
            author: { name: 'Ada' },
            isFavourite: false,
            dateModified: '2026-12-06T10:00:00.000Z',
          },
        ],
        nextOffset: null,
      }),
  });
  const first = renderWithProviders(<CollectionPage collectionId={K1} />, { route: `/collections/${K1}` });
  expect(await screen.findByRole('heading', { level: 1, name: 'Weeknights' })).toBeTruthy();
  expect(await screen.findByRole('link', { name: /Dal/ })).toBeTruthy();
  first.unmount();
  fakeApi({ [`/api/collections/${K1}/recipes`]: () => jsonError(404, 'nope') });
  renderWithProviders(<CollectionPage collectionId={K1} />, { route: `/collections/${K1}` });
  expect(await screen.findByText("This collection doesn't exist, or it isn't shared with you.")).toBeTruthy();
});

test("someone else's collection says what you may do in it, and offers no sharing", async () => {
  fakeApi({
    [`/api/collections/${K1}`]: () => Response.json({ ...list[0], isOwner: false, permissionType: 'ReadPermission' }),
    [`/api/collections/${K1}/recipes`]: () => Response.json({ items: [], nextOffset: null }),
  });
  renderWithProviders(<CollectionPage collectionId={K1} />, { route: `/collections/${K1}` });
  expect(await screen.findByText('Shared with your household. You can look, not change it.')).toBeTruthy();
  expect(await screen.findByText('Nothing in this collection is visible to you yet.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Share with household' })).toBeNull();
});
