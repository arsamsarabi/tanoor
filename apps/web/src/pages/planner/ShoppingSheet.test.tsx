import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { PlannerPage } from './PlannerPage';

const LIST = '66666666-6666-4666-8666-666666666666';
const made = {
  listId: LIST,
  itemCount: 4,
  onHand: [
    { name: 'potatoes', quantity: { value: 1 }, unitText: 'kg', expires: null },
    { name: 'milk', quantity: null, unitText: null, expires: '2001-05-04' },
  ],
  optional: [],
  withoutIngredients: [{ name: 'Takeaway', startDate: '2027-01-05' }],
};
const api = (post: (req: Request) => Response | Promise<Response>) =>
  fakeApi({
    '/api/meal-plan': () => Response.json([]),
    '/api/households': () => Response.json([]),
    '/api/shopping-lists/from-plan': post,
  });
const open = async (): Promise<HTMLElement> => {
  renderWithProviders(<PlannerPage date="2027-01-06" />, { route: '/planner' });
  await userEvent.click(await screen.findByRole('button', { name: 'Shopping list' }));
  return screen.findByRole('dialog', { name: 'Shopping list' });
};

test('makes a list for the week shown and says what was left off', async () => {
  let body: unknown;
  api(async (req) => {
    body = await req.json();
    return Response.json(made, { status: 201 });
  });
  const sheet = await open();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Make list' }));
  expect(await within(sheet).findByText('List made. Things to buy: 4')).toBeTruthy();
  expect(body).toEqual({ name: 'Shopping 4 – 10 Jan 2027', from: '2027-01-04', to: '2027-01-10' });
  expect(within(sheet).getByRole('region', { name: 'Already have, left off' }).textContent).toContain('1 kg potatoes');
  expect(within(sheet).getByText('milk · expired')).toBeTruthy();
  expect(within(sheet).getByText('Takeaway, Tue 5 Jan')).toBeTruthy();
  expect(within(sheet).getByRole('link', { name: 'Open list' }).getAttribute('href')).toBe(`/shopping/${LIST}`);
});

test('a refusal keeps the form and says why', async () => {
  api(() => jsonError(400, 'too many'));
  const sheet = await open();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Make list' }));
  expect((await within(sheet).findByRole('alert')).textContent).toContain("Couldn't make the list.");
  expect(within(sheet).getByRole('button', { name: 'Make list' })).toBeTruthy();
});
