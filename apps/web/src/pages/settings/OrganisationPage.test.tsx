import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { OrganisationPage } from './OrganisationPage';

const C1 = '11111111-1111-4111-8111-111111111111';

test('lists categories and tags with counts; delete confirmation says recipes stay', async () => {
  const fake = fakeApi({
    '/api/categories': () => Response.json([{ id: C1, name: 'Dinner', recipeCount: 3 }]),
    [`/api/categories/${C1}`]: () => new Response(null, { status: 204 }),
    '/api/tags': () => Response.json([]),
  });
  renderWithProviders(<OrganisationPage />, { route: '/settings/organisation' });
  expect(await screen.findByText('3 recipes')).toBeTruthy();
  expect(await screen.findByText('No tags yet. Add your first one.')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Delete Dinner' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText(/Your recipes stay/)).toBeTruthy();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(true));
});

test('renaming to a taken name shows a field error; a load failure offers retry', async () => {
  fakeApi({
    '/api/categories': () => Response.json([{ id: C1, name: 'Dinner', recipeCount: 3 }]),
    [`/api/categories/${C1}`]: () => jsonError(409, 'dup'),
    '/api/tags': () => jsonError(500, 'down'),
  });
  renderWithProviders(<OrganisationPage />, { route: '/settings/organisation' });
  await userEvent.click(await screen.findByRole('button', { name: 'Rename Dinner' }));
  const boxes = screen.getAllByRole('textbox', { name: 'Category name' });
  const box = boxes[boxes.length - 1] as HTMLElement;
  await userEvent.clear(box);
  await userEvent.type(box, 'Lunch');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('You already have a category with this name.')).toBeTruthy();
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your tags.");
});
