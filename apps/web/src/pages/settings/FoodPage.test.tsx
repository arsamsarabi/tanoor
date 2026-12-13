import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { FoodPage } from './FoodPage';

const none = { suitableForDiet: [], allergens: [], measurement: null };
const echo = async (req: Request): Promise<Response> => Response.json(req.method === 'PUT' ? await req.json() : none);
const sent = async (requests: Request[]): Promise<unknown[]> =>
  Promise.all(requests.filter((r) => r.method === 'PUT').map((r) => r.clone().json()));

test('ticking an allergen in the dropdown saves it at once and shows it as a chip', async () => {
  const fake = fakeApi({ '/api/me/preferences': echo });
  renderWithProviders(<FoodPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Choose allergens' }));
  const list = await screen.findByRole('dialog', { name: 'Allergens I avoid' });
  await userEvent.type(within(list).getByRole('searchbox', { name: 'Search' }), 'pea');
  expect(within(list).getAllByRole('checkbox')).toHaveLength(1);
  await userEvent.click(within(list).getByRole('checkbox', { name: 'Peanuts' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved.'));
  expect(await sent(fake.requests)).toEqual([{ ...none, allergens: ['peanuts'] }]);
  expect(screen.getByText(/They are not a guarantee/)).toBeTruthy();
  await userEvent.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Remove Peanuts' })).toBeTruthy();
});

test('removing a chip saves without it and moves focus to the dropdown', async () => {
  const fake = fakeApi({
    '/api/me/preferences': async (req: Request) =>
      Response.json(req.method === 'PUT' ? await req.json() : { ...none, suitableForDiet: ['VeganDiet'] }),
  });
  renderWithProviders(<FoodPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Vegan' }));
  expect(screen.queryByRole('button', { name: 'Remove Vegan' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Choose diets' }));
  await waitFor(async () => expect(await sent(fake.requests)).toEqual([none]));
});

test('a search with no match says so', async () => {
  fakeApi({ '/api/me/preferences': echo });
  renderWithProviders(<FoodPage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Choose diets' }));
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Search' }), 'zzz');
  expect(screen.getByText('Nothing matches.')).toBeTruthy();
});

test('a failed save says so and Try again sends the same choice', async () => {
  let fail = true;
  const fake = fakeApi({
    '/api/me/preferences': async (req: Request) => {
      if (req.method === 'PUT' && fail) return Response.json({ message: 'down' }, { status: 500 });
      return echo(req);
    },
  });
  renderWithProviders(<FoodPage />);
  await userEvent.click(await screen.findByRole('radio', { name: 'Metric (g, ml)' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save your preferences.");
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(await sent(fake.requests)).toEqual([
    { ...none, measurement: 'metric' },
    { ...none, measurement: 'metric' },
  ]);
});

test('a load failure offers Try again', async () => {
  let fail = true;
  fakeApi({
    '/api/me/preferences': () => (fail ? Response.json({ error: 'down' }, { status: 500 }) : Response.json(none)),
  });
  renderWithProviders(<FoodPage />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your preferences.");
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Choose diets' })).toBeTruthy();
});

test('the unit system follows the instance until you choose your own', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ defaultMeasurement: 'imperial' })),
    '/api/me/preferences': echo,
  });
  renderWithProviders(<FoodPage />);
  const followed = await screen.findByRole('radio', {
    name: "Use this Tanoor's default (US customary (oz, lb, cups, spoons))",
  });
  expect(followed.getAttribute('aria-checked')).toBe('true');
});
