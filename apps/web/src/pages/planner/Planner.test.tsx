import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { PlannerPage } from './PlannerPage';

const HOME = '22222222-2222-4222-8222-222222222222';
const RECIPE = '33333333-3333-4333-8333-333333333333';
const meal = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: '44444444-4444-4444-8444-444444444444',
  household: null,
  canEdit: true,
  startDate: '2027-01-05',
  startTime: '19:00',
  mealSlot: 'dinner',
  name: 'Red lentil dal',
  workFeatured: { id: RECIPE, name: 'Red lentil dal' },
  recipeYield: 4,
  description: null,
  version: 3,
  dateCreated: '2027-01-01T10:00:00.000Z',
  dateModified: '2027-01-01T10:00:00.000Z',
  ...over,
});
const settings = {
  slots: [
    { slot: 'breakfast', time: '08:00', shown: true },
    { slot: 'lunch', time: '12:30', shown: true },
    { slot: 'snack', time: '15:30', shown: false },
    { slot: 'dinner', time: '19:00', shown: true },
  ],
  defaultHouseholdId: HOME,
};
const household = { id: HOME, name: 'Home', image: null, roleName: 'member', memberCount: 2 };
const api = (meals: unknown[], over: Record<string, (req: Request) => Response | Promise<Response>> = {}) =>
  fakeApi({
    '/api/meal-plan': () => Response.json(meals),
    '/api/meal-plan/settings': () => Response.json(settings),
    '/api/households': () => Response.json([household]),
    ...over,
  });
const render = (view?: 'month'): void => {
  renderWithProviders(<PlannerPage {...(view ? { view } : {})} date="2027-01-06" />, { route: '/planner' });
};

afterEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

test('the week: each meal under its day, opened by its card; one you may only read links to the recipe', async () => {
  const fake = api([
    meal(),
    meal({ id: '55555555-5555-4555-8555-555555555555', name: 'Toast', workFeatured: null, canEdit: false }),
    meal({ id: '66666666-6666-4666-8666-666666666666', name: 'Soup', canEdit: false }),
  ]);
  render();
  expect((await screen.findByRole('link', { name: 'Soup' })).getAttribute('href')).toBe(`/recipes/${RECIPE}`);
  expect(screen.queryByRole('link', { name: 'Red lentil dal' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Edit Red lentil dal' }));
  const opened = await screen.findByRole('dialog', { name: 'Edit meal' });
  expect(within(opened).getByRole('link', { name: 'Recipe: Red lentil dal' }).getAttribute('href')).toBe(
    `/recipes/${RECIPE}`,
  );
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('button', { name: 'Edit Toast' })).toBeNull();
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7);
  const asked = new URL(fake.requests.find((r) => r.url.includes('from='))?.url ?? '');
  expect([asked.searchParams.get('from'), asked.searchParams.get('to')]).toEqual(['2027-01-04', '2027-01-10']);
});

test('the week: loading, error and empty', async () => {
  api([], { '/api/meal-plan': () => new Promise<Response>(() => undefined) });
  const first = renderWithProviders(<PlannerPage date="2027-01-06" />, { route: '/planner' });
  expect(await screen.findAllByRole('status')).not.toHaveLength(0);
  first.unmount();
  api([], { '/api/meal-plan': () => jsonError(500, 'down') });
  const second = renderWithProviders(<PlannerPage date="2027-01-06" />, { route: '/planner' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your meal plan.");
  second.unmount();
  api([]);
  render();
  expect(await screen.findByText('Nothing planned this week. Add a meal to any day.')).toBeTruthy();
});

test('adding a meal goes to the last plan used, shown and changeable', async () => {
  const fake = api([], { '/api/meal-plan/entries': () => Response.json(meal(), { status: 201 }) });
  render();
  await userEvent.click(await screen.findByRole('button', { name: 'Add a meal on Thursday 7 January' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add a meal' });
  const plan = await within(sheet).findByRole('combobox', { name: 'Plan for' });
  expect(plan.textContent).toContain('Home');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to plan' }));
  expect(within(sheet).getByText("Say what you're eating.")).toBeTruthy();
  await userEvent.type(within(sheet).getByRole('textbox', { name: 'Recipe or meal' }), 'Leftovers');
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Lunch' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add to plan' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const sent = fake.requests.find((r) => r.method === 'POST');
  expect(await sent?.json()).toEqual({
    householdId: HOME,
    startDate: '2027-01-07',
    mealSlot: 'lunch',
    startTime: '12:30',
    name: 'Leftovers',
    recipeId: null,
    recipeYield: null,
    description: null,
  });
});

test('editing sends the version and leaves an untouched recipe link alone; a stale save says so', async () => {
  const fake = api([meal({ workFeatured: null })], {
    '/api/meal-plan/entries/44444444-4444-4444-8444-444444444444': () => jsonError(409, 'stale'),
  });
  render();
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Red lentil dal' }));
  const sheet = await screen.findByRole('dialog', { name: 'Edit meal' });
  await userEvent.click(await within(sheet).findByRole('button', { name: 'Save' }));
  expect((await within(sheet).findByRole('alert')).textContent).toContain('changed somewhere else');
  const body = (await fake.requests.find((r) => r.method === 'PATCH')?.json()) as Record<string, unknown>;
  expect(body.version).toBe(3);
  expect('recipeId' in body).toBe(false);
  expect('householdId' in body).toBe(false);
});

test('offline, what is loaded stays readable and the controls are off', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  api([]);
  render();
  expect(await screen.findByText('You are offline. Changes need a connection.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add meal' }).hasAttribute('disabled')).toBe(true);
});

test('the month: each day opens its week and says how much is planned', async () => {
  api([meal()]);
  render('month');
  const day = await screen.findByRole('link', { name: 'Tuesday 5 January, 1 meal' });
  expect(day.getAttribute('href')).toContain('date=2027-01-05');
  expect(screen.getByRole('link', { name: 'Wednesday 6 January, 0 meals' })).toBeTruthy();
});
