import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { PantryPage } from './PantryPage';
import { ShoppingListPage } from './ShoppingListPage';
import { ShoppingListsPage } from './ShoppingListsPage';

const P = '66666666-6666-4666-8666-666666666666';
const item = (id: string, name: string, over: object = {}): object => ({
  id,
  name,
  quantity: null,
  unitText: null,
  checked: false,
  expires: null,
  location: null,
  description: null,
  image: null,
  onHand: false,
  onHandExpires: null,
  ...over,
});
const potatoes = item('a', 'potatoes');
const rice = item('b', 'rice');
const summary = (over: object = {}): object => ({
  id: P,
  name: 'Pantry',
  kind: 'pantry',
  dateCreated: '2026-12-14T10:00:00.000Z',
  itemCount: 2,
  uncheckedCount: 2,
  isOwner: true,
  ownerName: 'Ann',
  ...over,
});
const detail = (items: object[], over: object = {}): Response =>
  Response.json({ ...summary(), canEdit: true, itemListElement: items, ...over });

afterEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

const renderPantry = (): void => {
  renderWithProviders(<PantryPage />, { route: '/shopping/pantry' });
};

test('the first visit makes the pantry; adding sends the name and any amount', async () => {
  let items: object[] = [];
  const fake = fakeApi({
    '/api/shopping-lists': () => Response.json([]),
    '/api/pantry': () => detail([]),
    [`/api/shopping-lists/${P}`]: () => detail(items),
    [`/api/shopping-lists/${P}/items`]: () => {
      items = [potatoes];
      return Response.json(potatoes, { status: 201 });
    },
  });
  renderPantry();
  expect(await screen.findByRole('heading', { level: 2, name: 'Your pantry is empty' })).toBeTruthy();
  const field = screen.getByRole('textbox', { name: 'Add to the pantry' });
  const status = screen.getByRole('status');
  await userEvent.type(field, '2 kg potatoes{Enter}');
  expect(await screen.findByRole('button', { name: 'Remove potatoes' })).toBeTruthy();
  expect(await fake.requests.find((r: Request) => r.method === 'POST')?.json()).toEqual({
    name: 'potatoes',
    quantity: { value: 2 },
    unitText: 'kg',
  });
  expect(screen.queryByRole('checkbox')).toBeNull();
  // The same element that was there while empty, so the change is announced.
  expect(status.textContent).toBe('In your pantry: 1');
  expect(document.activeElement).toBe(field);
});

test('an existing pantry is not written to; a name already there says so', async () => {
  const fake = fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () => detail([potatoes]),
    [`/api/shopping-lists/${P}/items`]: () => Response.json(potatoes, { status: 201 }),
  });
  renderPantry();
  await userEvent.type(await screen.findByRole('textbox', { name: 'Add to the pantry' }), 'potato{Enter}');
  expect(await screen.findByText('potatoes is already in the pantry.')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Remove potatoes' })).toHaveLength(1);
  expect(fake.requests.some((r: Request) => r.method === 'PUT')).toBe(false);
});

test('removing moves focus to the next bin, then to the add field', async () => {
  let items = [potatoes, rice];
  const removing = (keep: object[]) => (): Response => {
    items = keep;
    return new Response(null, { status: 204 });
  };
  fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () => detail(items),
    [`/api/shopping-lists/${P}/items/a`]: removing([rice]),
    [`/api/shopping-lists/${P}/items/b`]: removing([]),
  });
  renderPantry();
  await userEvent.click(await screen.findByRole('button', { name: 'Remove potatoes' }));
  const next = screen.getByRole('button', { name: 'Remove rice' });
  await waitFor(() => expect(document.activeElement).toBe(next));
  await userEvent.click(next);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Add to the pantry' })));
});

test('a failed removal says so and keeps the row', async () => {
  fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () => detail([potatoes]),
    [`/api/shopping-lists/${P}/items/a`]: () => jsonError(500, 'down'),
  });
  renderPantry();
  await userEvent.click(await screen.findByRole('button', { name: 'Remove potatoes' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't remove that.");
  expect(screen.getByRole('button', { name: 'Remove potatoes' })).toBeTruthy();
});

test('shared pantries are listed by owner under your own', async () => {
  fakeApi({
    '/api/shopping-lists': () =>
      Response.json([summary(), summary({ id: 'sams', isOwner: false, ownerName: 'Sam', itemCount: 4 })]),
    [`/api/shopping-lists/${P}`]: () => detail([]),
  });
  renderPantry();
  const link = await screen.findByRole('link', { name: /Sam's pantry/ });
  expect(link.getAttribute('href')).toBe('/shopping/sams');
  expect(link.textContent).toContain('In it: 4');
  expect(screen.getByRole('heading', { level: 2, name: 'Shared with you' })).toBeTruthy();
});

test('your pantry still shows when the lists cannot be read', async () => {
  fakeApi({
    '/api/shopping-lists': () => jsonError(500, 'down'),
    '/api/pantry': () => detail([]),
    [`/api/shopping-lists/${P}`]: () => detail([potatoes]),
  });
  renderPantry();
  expect(await screen.findByRole('button', { name: 'Remove potatoes' })).toBeTruthy();
  expect(screen.getByText("Couldn't load what is shared.")).toBeTruthy();
});

test('a viewer of a shared pantry can only look', async () => {
  fakeApi({ [`/api/shopping-lists/${P}`]: () => detail([potatoes], { isOwner: false, canEdit: false }) });
  renderWithProviders(<ShoppingListPage listId={P} />, { route: `/shopping/${P}` });
  expect(await screen.findByRole('heading', { level: 1, name: "Ann's pantry" })).toBeTruthy();
  expect(screen.getByText('Shared by Ann. You can look, but not change it.')).toBeTruthy();
  expect(screen.getByText('potatoes')).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
  // Looking is all there is: the row opens, and nothing removes.
  expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Open potatoes' })]);
  expect(screen.getByRole('link', { name: 'Pantry' }).getAttribute('href')).toBe('/shopping/pantry');
  await userEvent.click(screen.getByRole('button', { name: 'Open potatoes' }));
  expect(await screen.findByRole('dialog', { name: 'potatoes' })).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

test('your pantry by its own address offers sharing, never rename or delete', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  fakeApi({ [`/api/shopping-lists/${P}`]: () => detail([potatoes]) });
  renderWithProviders(<ShoppingListPage listId={P} />, { route: `/shopping/${P}` });
  expect(await screen.findByRole('heading', { level: 1, name: 'Pantry' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Share with household' })).toBeTruthy();
  for (const name of ['Rename list', 'Delete list']) expect(screen.queryByRole('button', { name })).toBeNull();
  // Offline: still readable, nothing changes.
  for (const name of ['Add', 'Remove potatoes']) {
    expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
  }
});

test('a list marks what you already have, not what is ticked, and the lists page leaves pantries out', async () => {
  fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () =>
      detail(
        [
          item('a', 'potatoes', { onHand: true }),
          item('b', 'rice', { onHand: true, checked: true }),
          item('c', 'sweet potatoes'),
        ],
        { kind: 'list', name: 'Weekly' },
      ),
  });
  const list = renderWithProviders(<ShoppingListPage listId={P} />, { route: `/shopping/${P}` });
  expect(await screen.findByRole('checkbox', { name: 'potatoes Already have' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'rice' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'sweet potatoes' })).toBeTruthy();
  list.unmount();
  renderWithProviders(<ShoppingListsPage />, { route: '/shopping' });
  expect(await screen.findByRole('heading', { level: 2, name: 'No shopping lists yet' })).toBeTruthy();
});

// Far enough off that the real date never catches up with "later".
const PAST = '2001-05-04';
const LATER = '2999-01-31';

test('rows are shelved by place, earliest first, and say in words what is past its date', async () => {
  fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () =>
      detail([
        item('a', 'salt'),
        item('b', 'yoghurt', { location: 'fridge', expires: LATER }),
        item('c', 'milk', { location: 'fridge', expires: PAST, quantity: { value: 2 }, unitText: 'l' }),
      ]),
  });
  renderPantry();
  await screen.findByRole('button', { name: 'Open milk' });
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Fridge', 'No place set']);
  expect(screen.getAllByRole('button', { name: /^Open / }).map((b) => b.getAttribute('aria-label'))).toEqual([
    'Open milk',
    'Open yoghurt',
    'Open salt',
  ]);
  expect(screen.getByText('Expired 4 May 2001')).toBeTruthy();
  expect(screen.getByText('Expires 31 Jan 2999')).toBeTruthy();
  expect(screen.getByText('2 l')).toBeTruthy();
});

test('the sheet saves only what was changed, and returns to its row', async () => {
  let items = [item('a', 'potatoes', { quantity: { value: 2 } })];
  const fake = fakeApi({
    '/api/shopping-lists': () => Response.json([summary()]),
    [`/api/shopping-lists/${P}`]: () => detail(items),
    [`/api/shopping-lists/${P}/items/a`]: () => {
      items = [item('a', 'potatoes', { quantity: { value: 2 }, location: 'Shed', description: 'new' })];
      return Response.json(items[0]);
    },
  });
  renderPantry();
  await userEvent.click(await screen.findByRole('button', { name: 'Open potatoes' }));
  await userEvent.click(await screen.findByRole('radio', { name: 'Somewhere else' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Name of the place' }), 'Shed');
  await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), ' new ');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(await fake.requests.find((r: Request) => r.method === 'PATCH')?.json()).toEqual({
    location: 'Shed',
    description: 'new',
  });
  expect(await screen.findByRole('heading', { level: 2, name: 'Shed' })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open potatoes' })));
});

test('a list says when everything you have of something is past its date', async () => {
  fakeApi({
    [`/api/shopping-lists/${P}`]: () =>
      detail(
        [
          item('a', 'milk', { onHand: true, onHandExpires: PAST }),
          item('b', 'rice', { onHand: true, onHandExpires: LATER }),
        ],
        { kind: 'list', name: 'Weekly' },
      ),
  });
  renderWithProviders(<ShoppingListPage listId={P} />, { route: `/shopping/${P}` });
  expect(await screen.findByRole('checkbox', { name: 'milk Already have · expired' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'rice Already have' })).toBeTruthy();
});
