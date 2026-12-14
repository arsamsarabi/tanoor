import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { ShoppingListPage } from './ShoppingListPage';
import { ShoppingListsPage } from './ShoppingListsPage';

const L = '44444444-4444-4444-8444-444444444444';
const I = '55555555-5555-4555-8555-555555555555';
const potatoes = { id: I, name: 'potatoes', quantity: { value: 2 }, unitText: 'kg', checked: false, onHand: false };
const summary = {
  id: L,
  name: 'Weekly',
  kind: 'list',
  dateCreated: '2026-12-13T10:00:00.000Z',
  itemCount: 3,
  uncheckedCount: 2,
  isOwner: true,
  ownerName: 'Ann',
};
const detail = (items: unknown[] = [potatoes], over: object = {}): Response =>
  Response.json({
    id: L,
    name: 'Weekly',
    kind: 'list',
    dateCreated: summary.dateCreated,
    isOwner: true,
    ownerName: 'Ann',
    canEdit: true,
    itemListElement: items,
    ...over,
  });

afterEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

const renderList = (): void => {
  renderWithProviders(<ShoppingListPage listId={L} />, { route: `/shopping/${L}` });
};

test('the lists page links to each list and says what is left', async () => {
  fakeApi({ '/api/shopping-lists': () => Response.json([summary]) });
  renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  const link = await screen.findByRole('link', { name: /Weekly/ });
  expect(link.getAttribute('href')).toBe(`/shopping/${L}`);
  expect(link.textContent).toContain('To buy: 2');
});

test('the lists page: empty, loading and error', async () => {
  fakeApi({ '/api/shopping-lists': () => Response.json([]) });
  const first = renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  expect(await screen.findByRole('heading', { level: 2, name: 'No shopping lists yet' })).toBeTruthy();
  first.unmount();
  fakeApi({ '/api/shopping-lists': () => new Promise<Response>(() => undefined) });
  const second = renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  expect(await screen.findAllByRole('status')).not.toHaveLength(0);
  second.unmount();
  fakeApi({ '/api/shopping-lists': () => jsonError(500, 'down') });
  renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your shopping lists.");
});

test('a list that is not yours says it is not found', async () => {
  fakeApi({ [`/api/shopping-lists/${L}`]: () => jsonError(404, 'no') });
  renderList();
  expect(await screen.findByRole('heading', { level: 1, name: 'List not found' })).toBeTruthy();
});

test('a list: loading, then a failed load can be retried', async () => {
  fakeApi({ [`/api/shopping-lists/${L}`]: () => new Promise<Response>(() => undefined) });
  const first = renderWithProviders(<ShoppingListPage listId={L} />, { route: `/shopping/${L}` });
  expect(await screen.findAllByRole('status')).not.toHaveLength(0);
  first.unmount();
  fakeApi({ [`/api/shopping-lists/${L}`]: () => jsonError(500, 'down') });
  renderList();
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your list.");
  fakeApi({ [`/api/shopping-lists/${L}`]: () => detail() });
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('checkbox', { name: '2 kg potatoes' })).toBeTruthy();
});

test('adding sends the line split into amount, unit and name, then clears the field', async () => {
  const fake = fakeApi({
    [`/api/shopping-lists/${L}`]: () => detail([]),
    [`/api/shopping-lists/${L}/items`]: () => Response.json(potatoes, { status: 201 }),
  });
  renderList();
  const field = await screen.findByRole('textbox', { name: 'Add an item' });
  await userEvent.type(field, '2 kg potatoes{Enter}');
  await waitFor(() => expect((field as HTMLInputElement).value).toBe(''));
  const post = fake.requests.find((r: Request) => r.method === 'POST');
  expect(await post?.json()).toEqual({ name: 'potatoes', quantity: { value: 2 }, unitText: 'kg' });
  expect(document.activeElement).toBe(field);
});

test('a failed add keeps the text and says so', async () => {
  fakeApi({
    [`/api/shopping-lists/${L}`]: () => detail([]),
    [`/api/shopping-lists/${L}/items`]: () => jsonError(500, 'down'),
  });
  renderList();
  const field = await screen.findByRole('textbox', { name: 'Add an item' });
  await userEvent.type(field, 'eggs{Enter}');
  expect(await screen.findByText("Couldn't add that. Try again.")).toBeTruthy();
  expect((field as HTMLInputElement).value).toBe('eggs');
});

test('ticking shows at once and is put back if the server refuses', async () => {
  let answer: (r: Response) => void = () => undefined;
  const fake = fakeApi({
    [`/api/shopping-lists/${L}`]: () => detail(),
    [`/api/shopping-lists/${L}/items/${I}`]: () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
  });
  renderList();
  const box = await screen.findByRole('checkbox', { name: '2 kg potatoes' });
  await userEvent.click(box);
  await waitFor(() => expect(box.getAttribute('aria-checked')).toBe('true'));
  await waitFor(() => expect(fake.requests.some((r: Request) => r.method === 'PATCH')).toBe(true));
  expect(await fake.requests.find((r: Request) => r.method === 'PATCH')?.json()).toEqual({ checked: true });
  answer(jsonError(500, 'down'));
  await waitFor(() => expect(box.getAttribute('aria-checked')).toBe('false'));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save that.");
});

test('the edit sheet steps the amount and saves; removing takes the item off and focuses the title', async () => {
  let items = [potatoes];
  const fake = fakeApi({
    [`/api/shopping-lists/${L}`]: () => detail(items),
    [`/api/shopping-lists/${L}/items/${I}`]: (req: Request) => {
      if (req.method !== 'DELETE') return Response.json(potatoes);
      items = [];
      return new Response(null, { status: 204 });
    },
  });
  renderList();
  await userEvent.click(await screen.findByRole('button', { name: 'Edit potatoes' }));
  let sheet = await screen.findByRole('dialog');
  await userEvent.click(within(sheet).getByRole('button', { name: 'One more' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await fake.requests.find((r: Request) => r.method === 'PATCH')?.json()).toEqual({
    name: 'potatoes',
    quantity: { value: 3 },
    unitText: 'kg',
  });

  await userEvent.click(screen.getByRole('button', { name: 'Edit potatoes' }));
  sheet = await screen.findByRole('dialog');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Remove from list' }));
  await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('deleting the list asks first', async () => {
  const fake = fakeApi({
    [`/api/shopping-lists/${L}`]: (req: Request) =>
      req.method === 'DELETE' ? new Response(null, { status: 204 }) : detail(),
  });
  renderList();
  await userEvent.click(await screen.findByRole('button', { name: 'Delete list' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(true));
});

test('offline, an open list stays readable and its controls are off with the reason', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  fakeApi({ [`/api/shopping-lists/${L}`]: () => detail() });
  renderList();
  const box = await screen.findByRole('checkbox', { name: '2 kg potatoes' });
  expect((box as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('You are offline. Changes need a connection.')).toBeTruthy();
});

test('a member of the household can change a shared list, but not rename, delete or share it', async () => {
  fakeApi({ [`/api/shopping-lists/${L}`]: () => detail([potatoes], { isOwner: false }) });
  renderList();
  expect(await screen.findByText('Shared by Ann.')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Add an item' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit potatoes' })).toBeTruthy();
  for (const name of ['Rename list', 'Delete list', 'Share with household']) {
    expect(screen.queryByRole('button', { name })).toBeNull();
  }
});

test('a viewer of the household can only look', async () => {
  fakeApi({ [`/api/shopping-lists/${L}`]: () => detail([potatoes], { isOwner: false, canEdit: false }) });
  renderList();
  const box = await screen.findByRole('checkbox', { name: '2 kg potatoes' });
  expect((box as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('textbox', { name: 'Add an item' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit potatoes' })).toBeNull();
});

test('the lists page names who shared a list with you', async () => {
  fakeApi({ '/api/shopping-lists': () => Response.json([{ ...summary, isOwner: false }]) });
  renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  expect((await screen.findByRole('link', { name: /Weekly/ })).textContent).toContain('Shared by Ann · To buy: 2');
});
