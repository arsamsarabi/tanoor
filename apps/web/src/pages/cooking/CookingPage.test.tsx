import { afterEach, beforeEach, expect, setSystemTime, test } from 'bun:test';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { CookingPage } from './CookingPage';

/** The unit system the fake instance and cook choose; tests that are not about units show amounts as written. */
const units: { default: string; own: string | null } = { default: 'as_authored', own: null };
beforeEach(() => {
  units.default = 'as_authored';
  units.own = null;
});
const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const FLOUR = 'item-flour';
const signedIn = (): Response => Response.json({ user: { id: '2', name: 'Bo', emailVerified: true }, session: {} });
const step = (id: string, text: string): Record<string, unknown> => ({ id, text, image: null });

const recipe = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID,
  name: 'Pancakes',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: FLOUR,
          name: 'flour',
          quantity: { value: 1.5 },
          unitText: 'cups',
          preparation: 'sifted',
          optional: false,
          alternatives: [{ name: 'oat flour', quantity: { value: 2 }, unitText: 'cups', preparation: null }],
        },
        {
          id: 'item-salt',
          name: 'salt',
          quantity: null,
          unitText: null,
          preparation: null,
          optional: true,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [
    { name: null, itemListElement: [step('s1', 'Whisk the batter.'), step('s2', 'Rest it for 10 minutes.')] },
    { name: 'Cooking', itemListElement: [step('s3', 'Fry each side.')] },
  ],
  recipeYield: { value: 4, unitText: 'pancakes' },
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
  author: { name: 'Ada' },
  visibility: 'private',
  version: 1,
  isOwner: true,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
  ...over,
});

interface Note {
  text: string;
  dateModified: string | null;
}
function show(
  over: Record<string, unknown> = {},
  session: () => Response = signedIn,
  note: Note = { text: '', dateModified: null },
): ReturnType<typeof fakeApi> {
  let saved = note;
  return fakeApi({
    '/api/instance': () => Response.json(instanceBody({ defaultMeasurement: units.default })),
    '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [], measurement: units.own }),
    '/api/auth/get-session': session,
    [`/api/recipes/${ID}`]: () => Response.json(recipe(over)),
    [`/api/recipes/${ID}/cooking-note`]: async (req: Request) => {
      if (req.method === 'PUT') saved = { text: ((await req.json()) as { text: string }).text, dateModified: 'now' };
      return Response.json(saved);
    },
  });
}

beforeEach(() => {
  sessionStorage.clear();
  units.default = 'as_authored';
  units.own = null;
});
afterEach(() => setSystemTime());

const open = (stepNo?: unknown): ReturnType<typeof renderWithProviders> =>
  renderWithProviders(<CookingPage recipeId={ID} step={stepNo} />, { route: `/recipes/${ID}/cook` });

/** The note is loaded once its request has answered; opening the sheet earlier would be replaced as it arrives. */
const noteLoaded = async (api: ReturnType<typeof fakeApi>): Promise<void> => {
  await waitFor(() => expect(api.requests.some((r) => r.url.includes('cooking-note'))).toBe(true));
  await new Promise((r) => setTimeout(r, 60));
};

test('shows the first step large, with progress, a disabled Previous and a link to the next step', async () => {
  show();
  open();
  expect(await screen.findByRole('heading', { level: 1, name: 'Pancakes' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Step 1' })).toBeTruthy();
  expect(screen.getByText('Whisk the batter.').className).toContain('text-cook');
  expect(screen.getByText('Step 1 of 3')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Previous step' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole('link', { name: 'Next step' }).getAttribute('href')).toBe(`/recipes/${ID}/cook?step=2`);
  expect(screen.getByRole('link', { name: 'Back to recipe' }).getAttribute('href')).toBe(`/recipes/${ID}`);
});

test('a later step shows its section name and links back; the last step offers Finish', async () => {
  show();
  open(3);
  expect(await screen.findByRole('heading', { level: 2, name: 'Step 3' })).toBeTruthy();
  expect(screen.getByText('Cooking')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Previous step' }).getAttribute('href')).toBe(`/recipes/${ID}/cook?step=2`);
  expect(screen.getByRole('link', { name: 'Finish' }).getAttribute('href')).toBe(`/recipes/${ID}`);
  expect(screen.queryByRole('link', { name: 'Next step' })).toBeNull();
});

test('a step number out of range lands on a real step', async () => {
  show();
  open(99);
  expect(await screen.findByRole('heading', { level: 2, name: 'Step 3' })).toBeTruthy();
});

test('a recipe without steps says so and still lets you leave', async () => {
  show({ recipeInstructions: [] });
  open();
  expect(await screen.findByText('This recipe has no steps yet.')).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'Back to recipe' }).length).toBeGreaterThan(0);
});

test('loading shows a busy skeleton; a recipe you cannot read is not found; a failure offers a retry', async () => {
  show();
  const first = open();
  expect((await screen.findByRole('status')).closest('[aria-busy="true"]')).not.toBeNull();
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  first.unmount();

  fakeApi({ [`/api/recipes/${ID}`]: () => jsonError(404, 'Recipe not found') });
  const missing = open();
  expect(await screen.findByText("This recipe doesn't exist, or it isn't shared with you.")).toBeTruthy();
  missing.unmount();

  fakeApi({ [`/api/recipes/${ID}`]: () => jsonError(500, 'boom') });
  open();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a time in the step offers a timer; it counts from the clock and rings after a long sleep', async () => {
  show();
  open(2);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Start 10 minutes timer' }));
  const timer = await screen.findByRole('timer');
  expect(timer.textContent).toBe('10:00');
  expect(screen.getByText('Timer started: Step 2: 10 minutes, 10 min')).toBeTruthy();

  // The tab sleeps for an hour: no ticks happened, yet the timer reads done the moment it wakes.
  setSystemTime(new Date(Date.now() + 60 * 60_000));
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(screen.getByRole('timer').textContent).toBe('0:00'));
  expect(screen.getByText('Done · 10 min')).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toContain('Timer finished: Step 2: 10 minutes');
  // The countdown itself is not a live region.
  expect(screen.getByRole('timer').closest('[aria-live]')).toBeNull();

  await user.click(screen.getByRole('button', { name: /^Dismiss/ }));
  expect(screen.queryByRole('timer')).toBeNull();
});

test('a timer can be paused and carries on from what was left; a custom timer starts from the sheet', async () => {
  show();
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Add a timer' }));
  const sheet = await screen.findByRole('dialog');
  await user.type(within(sheet).getByLabelText('Minutes'), '5');
  await user.type(within(sheet).getByLabelText('Name (optional)'), 'Rice');
  await user.click(within(sheet).getByRole('button', { name: 'Start timer' }));
  expect((await screen.findByRole('timer')).textContent).toBe('5:00');
  expect(screen.getByText('Rice')).toBeTruthy();

  setSystemTime(new Date(Date.now() + 60_000));
  await user.click(screen.getByRole('button', { name: /^Pause/ }));
  expect(screen.getByRole('timer').textContent).toBe('4:00');
  setSystemTime(new Date(Date.now() + 10 * 60_000));
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  expect(screen.getByRole('timer').textContent).toBe('4:00');
  await user.click(screen.getByRole('button', { name: /^Resume/ }));
  expect(screen.getByText('Running · 5 min')).toBeTruthy();
});

test('a custom timer needs a length of time', async () => {
  show();
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Add a timer' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start timer' }));
  expect(await screen.findByText('Enter a length of time.')).toBeTruthy();
  expect(screen.queryByRole('timer')).toBeNull();
});

test('scaling servings scales the shown amounts, reset restores them, and the recipe request is untouched', async () => {
  const api = show();
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Ingredients' }));
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByText('4 pancakes')).toBeTruthy();
  expect(within(sheet).getByText(/1½ cups/)).toBeTruthy();
  for (let i = 0; i < 4; i += 1) await user.click(within(sheet).getByRole('button', { name: 'Scale up' }));
  expect(within(sheet).getByText('8 pancakes')).toBeTruthy();
  expect(within(sheet).getByText(/3 cups/)).toBeTruthy();
  expect(within(sheet).getByText(/or 4 cups oat flour/)).toBeTruthy();
  expect(screen.getAllByText('Scaled to 8 pancakes').length).toBeGreaterThan(0);
  await user.click(within(sheet).getByRole('button', { name: 'Reset scale' }));
  expect(within(sheet).getByText(/1½ cups/)).toBeTruthy();
  expect(api.requests.some((r) => r.method !== 'GET' && !r.url.includes('cooking-note'))).toBe(false);
});

test('a recipe with no yield scales by half steps as a multiplier', async () => {
  show({ recipeYield: null });
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Ingredients' }));
  const sheet = await screen.findByRole('dialog');
  await user.click(within(sheet).getByRole('button', { name: 'Scale up' }));
  expect(within(sheet).getByText('×1.5')).toBeTruthy();
  expect(within(sheet).getByText(/2¼ cups/)).toBeTruthy();
});

test('ticked ingredients are kept for the session, marked by a checked box and not colour alone', async () => {
  show();
  const first = open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Ingredients' }));
  const flour = await screen.findByRole('checkbox', { name: /flour/ });
  await user.click(flour);
  expect(flour.getAttribute('aria-checked')).toBe('true');
  expect(flour.closest('label')?.className).toContain('line-through');
  first.unmount();

  open();
  await user.click(await screen.findByRole('button', { name: 'Ingredients' }));
  expect((await screen.findByRole('checkbox', { name: /flour/ })).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('checkbox', { name: /salt/ }).getAttribute('aria-checked')).toBe('false');
});

test('a note loads, saves after typing stops, and reloads', async () => {
  const api = show({}, signedIn, { text: 'Less salt.', dateModified: 'x' });
  open();
  const user = userEvent.setup();
  await screen.findByRole('button', { name: 'Notes' });
  await noteLoaded(api);
  await user.click(screen.getByRole('button', { name: 'Notes' }));
  const box = await screen.findByRole('textbox', { name: 'Your notes on this recipe' });
  await waitFor(() => expect((box as HTMLTextAreaElement).value).toBe('Less salt.'));
  fireEvent.change(box, { target: { value: 'Less salt. More lemon.' } });
  fireEvent.blur(box);
  expect(await screen.findByText('Saved')).toBeTruthy();
  const puts = api.requests.filter((r) => r.method === 'PUT');
  expect(puts).toHaveLength(1);
  expect(await puts[0]?.json()).toEqual({ text: 'Less salt. More lemon.' });
});

test('a failed save shows an error and Try again, and keeps the text', async () => {
  let fail = true;
  const api = fakeApi({
    '/api/auth/get-session': signedIn,
    [`/api/recipes/${ID}`]: () => Response.json(recipe()),
    [`/api/recipes/${ID}/cooking-note`]: (req: Request) =>
      req.method === 'PUT'
        ? fail
          ? jsonError(500, 'boom')
          : Response.json({ text: 'x', dateModified: 'now' })
        : Response.json({ text: '', dateModified: null }),
  });
  open();
  const user = userEvent.setup();
  await screen.findByRole('button', { name: 'Notes' });
  await noteLoaded(api);
  await user.click(screen.getByRole('button', { name: 'Notes' }));
  const box = await screen.findByRole('textbox', { name: 'Your notes on this recipe' });
  fireEvent.change(box, { target: { value: 'x' } });
  fireEvent.blur(box);
  expect(await screen.findByText("Couldn't save your note.")).toBeTruthy();
  expect((box as HTMLTextAreaElement).value).toBe('x');
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Saved')).toBeTruthy();
});

test('signed out, notes ask you to sign in and make no note request', async () => {
  const api = show({ isOwner: false, visibility: 'public' }, signedOut);
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Notes' }));
  expect(await screen.findByRole('link', { name: /Sign in to keep your own notes/ })).toBeTruthy();
  expect(api.requests.some((r) => r.url.includes('cooking-note'))).toBe(false);
});

test('timers finished before the page opened show Done but stay quiet; a timer that ends while open rings once', async () => {
  const gone = { id: 'old', label: 'Rice', durationMs: 60_000, endsAt: Date.now() - 5000, remainingMs: 60_000 };
  sessionStorage.setItem(`tanoor.cook.${ID}`, JSON.stringify({ version: 1, checked: [], factor: 1, timers: [gone] }));
  show();
  open();
  expect(await screen.findByText('Done · 1 min')).toBeTruthy();
  expect(screen.getByRole('alert').textContent?.trim()).toBe('');

  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Add a timer' }));
  const sheet = await screen.findByRole('dialog');
  await user.type(within(sheet).getByLabelText('Seconds'), '30');
  await user.click(within(sheet).getByRole('button', { name: 'Start timer' }));
  await screen.findAllByRole('timer');
  setSystemTime(new Date(Date.now() + 60_000));
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Timer finished: Timer'));
  expect(screen.getByRole('alert').textContent).not.toContain('Rice');
});

test('timer buttons name their timer', async () => {
  show();
  open();
  const user = userEvent.setup();
  for (const label of ['Rice', 'Pasta']) {
    await user.click(await screen.findByRole('button', { name: 'Add a timer' }));
    const sheet = await screen.findByRole('dialog');
    await user.type(within(sheet).getByLabelText('Minutes'), '3');
    await user.type(within(sheet).getByLabelText('Name (optional)'), label);
    await user.click(within(sheet).getByRole('button', { name: 'Start timer' }));
    await screen.findByText(label);
  }
  expect(screen.getByRole('button', { name: 'Pause: Rice' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pause: Pasta' })).toBeTruthy();
});

test('cooking mode scales first, then converts to your unit system, and marks the figures as approximate', async () => {
  units.own = 'metric';
  show();
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Ingredients' }));
  const sheet = await screen.findByRole('dialog');
  await waitFor(() => expect(within(sheet).getByText(/350 ml/)).toBeTruthy());
  expect(within(sheet).getByText(/Written as 1½ cups/)).toBeTruthy();
  for (let i = 0; i < 4; i += 1) await user.click(within(sheet).getByRole('button', { name: 'Scale up' }));
  // Twice the flour is 3 cups, about 710 ml.
  expect(within(sheet).getByText(/710 ml/)).toBeTruthy();
  expect(sheet.textContent).toContain('950 ml oat flour (Written as 4 cups)');
});
