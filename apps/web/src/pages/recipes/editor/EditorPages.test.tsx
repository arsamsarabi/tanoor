import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppHeader } from '@/components';
import { Toaster } from '@/components/ui/sonner';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { EditRecipePage, NewRecipePage } from './EditorPages';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const STEP = '5d2e8f61-0a4b-4c3d-9e7f-1b2c3d4e5f60';
const STALE = 'This recipe changed since you opened it. Reload to see the latest version.';
const box = (name: string): HTMLElement => screen.getByRole('textbox', { name });
const openTab = (name: string): Promise<void> => userEvent.click(screen.getByRole('tab', { name }));

const recipe = (version: number, name: string): Record<string, unknown> => ({
  id: ID,
  name,
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [{ name: null, itemListElement: [{ id: STEP, text: 'Boil.', image: null }] }],
  recipeYield: null,
  prepTime: 'P1D',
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
  version,
  isOwner: true,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
});

test('labelled fields send a structured ingredient, then announce the save and open the recipe', async () => {
  const fake = fakeApi({ '/api/recipes': () => Response.json(recipe(1, 'Bread'), { status: 201 }) });
  const { router } = renderWithProviders(
    <>
      <NewRecipePage />
      <Toaster />
    </>,
    { route: '/recipes/new' },
  );
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  await userEvent.type(box('Prep time (minutes)'), '90');
  await openTab('Ingredients');
  await userEvent.type(box('Amount, ingredient 1'), '1 1/2');
  await userEvent.type(box('Unit, ingredient 1'), 'cups');
  await userEvent.type(box('Name, ingredient 1'), 'flour');
  await userEvent.type(box('Preparation, ingredient 1'), 'sifted');
  await userEvent.click(screen.getByRole('button', { name: 'More options for ingredient 1' }));
  await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Optional, ingredient 1' }));
  await openTab('Method');
  await userEvent.type(box('Step 1'), 'Mix.');
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/recipes/${ID}`));
  expect((await screen.findByText('Saved Bread.')).closest('[aria-live="polite"]')).toBeTruthy();
  const body = await fake.requests.find((r) => r.method === 'POST')?.json();
  expect(body.recipeIngredient).toEqual([
    {
      name: null,
      items: [
        {
          id: expect.any(String),
          name: 'flour',
          quantity: { value: 1.5 },
          unitText: 'cups',
          preparation: 'sifted',
          optional: true,
          alternatives: [],
        },
      ],
    },
  ]);
  expect(body.prepTime).toBe('PT1H30M');
});

test('diet and allergen fields carry the disclaimer', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.click(await screen.findByRole('tab', { name: 'Details' }));
  expect(await screen.findByText(/labels come from the recipe's author\. They are not a guarantee/)).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Suitable for' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Vegan' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Peanuts' })).toBeTruthy();
});

test('a bad amount saved from Basics opens Ingredients and focuses the amount; nothing is sent', async () => {
  const fake = fakeApi({});
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  await openTab('Ingredients');
  await userEvent.type(box('Name, ingredient 1'), 'flour');
  await userEvent.type(box('Amount, ingredient 1'), 'lots');
  await openTab('Basics');
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  expect(screen.getByRole('tab', { name: 'Ingredients' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByText('Enter an amount such as 2, 1 1/2, ½ or 2-3.')).toBeTruthy();
  expect(document.activeElement).toBe(box('Amount, ingredient 1'));
  expect(box('Amount, ingredient 1').getAttribute('aria-invalid')).toBe('true');
  expect(fake.requests.filter((r) => r.method === 'POST')).toHaveLength(0);
});

test('steps reorder with labelled Move buttons', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.click(await screen.findByRole('tab', { name: 'Method' }));
  await userEvent.type(box('Step 1'), 'First');
  await userEvent.click(screen.getByRole('button', { name: 'Add step' }));
  await userEvent.type(box('Step 2'), 'Second');
  await userEvent.click(screen.getByRole('button', { name: 'Move step 2 up' }));
  expect((box('Step 1') as HTMLTextAreaElement).value).toBe('Second');
  expect((box('Step 2') as HTMLTextAreaElement).value).toBe('First');
});

test('an edit sends its start version; a 409 says the recipe changed and Reload starts from the latest', async () => {
  let version = 3;
  const fake = fakeApi({
    [`/api/recipes/${ID}`]: (req: Request) =>
      req.method === 'PUT'
        ? Response.json({ error: 'Conflict' }, { status: 409 })
        : Response.json(recipe(version, version === 3 ? 'Soup' : 'Better soup')),
  });
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  expect(((await screen.findByRole('textbox', { name: 'Prep time (minutes)' })) as HTMLInputElement).value).toBe(
    '1440',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  expect((await screen.findByRole('alert')).textContent).toBe(STALE);
  const sent = await fake.requests.find((r) => r.method === 'PUT')?.json();
  // Untouched, so the same document goes back: P1D isn't re-read from its minutes.
  const {
    id,
    author,
    visibility,
    isOwner,
    isBasedOn,
    isBasedOnUrl,
    unverifiedFields,
    unparsedIngredientIds,
    dateCreated,
    dateModified,
    datePublished,
    ...stored
  } = recipe(3, 'Soup');
  expect(sent).toEqual(stored);
  expect(sent.prepTime).toBe('P1D');
  version = 4;
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
  await waitFor(() => expect((box('Recipe name') as HTMLInputElement).value).toBe('Better soup'));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('an edit announces the save, then opens the recipe', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => Response.json(recipe(3, 'Soup')) });
  const { router } = renderWithProviders(
    <>
      <EditRecipePage recipeId={ID} />
      <Toaster />
    </>,
    { route: `/recipes/${ID}/edit` },
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Save recipe' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/recipes/${ID}`));
  expect((await screen.findByText('Saved Soup.')).closest('[aria-live="polite"]')).toBeTruthy();
});

test('a recipe you cannot see says so', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => Response.json({ error: 'Not found' }, { status: 404 }) });
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  expect((await screen.findByRole('alert')).textContent).toContain("This recipe doesn't exist");
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('line labels carry their number, the amount hint shows once, and Remove moves focus on', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.click(await screen.findByRole('tab', { name: 'Ingredients' }));
  await userEvent.click(screen.getByRole('button', { name: 'Add ingredient' }));
  await userEvent.click(screen.getByRole('button', { name: 'More options for ingredient 1' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Add an alternative' }));
  expect(box('Amount, ingredient 2')).toBeTruthy();
  expect(box('Amount, ingredient 1, alternative 1')).toBeTruthy();
  expect(screen.getAllByText('Such as 2, 1 1/2, ½ or 2-3.')).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'More options for ingredient 1' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove ingredient 1' }));
  // Focus moves to the next line's menu button, which is now ingredient 1.
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More options for ingredient 1' }));
  await userEvent.click(screen.getByRole('button', { name: 'More options for ingredient 1' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove ingredient 1' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add ingredient' }));
});

test('Paste a list turns lines into rows that replace the empty starter line', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.click(await screen.findByRole('tab', { name: 'Ingredients' }));
  await userEvent.click(screen.getByRole('button', { name: 'Paste a list' }));
  await userEvent.type(
    await screen.findByRole('textbox', { name: 'Ingredients' }),
    '2 cups basmati rice, rinsed\n½ tsp salt',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add to the recipe (2)' }));
  expect((box('Amount, ingredient 1') as HTMLInputElement).value).toBe('2');
  expect((box('Unit, ingredient 1') as HTMLInputElement).value).toBe('cups');
  expect((box('Name, ingredient 1') as HTMLInputElement).value).toBe('basmati rice');
  expect((box('Preparation, ingredient 1') as HTMLInputElement).value).toBe('rinsed');
  expect((box('Name, ingredient 2') as HTMLInputElement).value).toBe('salt');
  expect(screen.queryByRole('textbox', { name: 'Name, ingredient 3' })).toBeNull();
});

test('a failed Reload says so and keeps the draft', async () => {
  let down = false;
  fakeApi({
    [`/api/recipes/${ID}`]: (req: Request) =>
      req.method === 'PUT'
        ? Response.json({ error: 'Conflict' }, { status: 409 })
        : down
          ? Response.json({ error: 'down' }, { status: 500 })
          : Response.json(recipe(3, 'Soup')),
  });
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), ' du jour');
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  await screen.findByRole('button', { name: 'Reload' });
  down = true;
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
  await waitFor(() =>
    expect(screen.getAllByRole('alert').map((a: HTMLElement) => a.textContent)).toContain("Couldn't load this recipe."),
  );
  expect((box('Recipe name') as HTMLInputElement).value).toBe('Soup du jour');
});

test('switching tabs keeps what was typed', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Dal');
  await openTab('Ingredients');
  await userEvent.type(box('Name, ingredient 1'), 'lentils');
  await openTab('Details');
  await userEvent.type(box('Notes'), 'Better the next day.');
  await openTab('Basics');
  expect((box('Recipe name') as HTMLInputElement).value).toBe('Dal');
  await openTab('Ingredients');
  expect((box('Name, ingredient 1') as HTMLInputElement).value).toBe('lentils');
  await openTab('Details');
  expect((box('Notes') as HTMLTextAreaElement).value).toBe('Better the next day.');
});

test('Preview shows the unsaved draft, read-only, and sends nothing', async () => {
  const fake = fakeApi({ [`/api/recipes/${ID}`]: () => Response.json(recipe(3, 'Soup')) });
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), ' du jour');
  await openTab('Preview');
  const preview = screen.getByRole('tabpanel', { name: 'Preview' });
  expect(within(preview).getByText('Soup du jour')).toBeTruthy();
  expect(within(preview).getByText('Boil.')).toBeTruthy();
  expect(within(preview).queryAllByRole('button')).toHaveLength(0);
  expect(within(preview).queryAllByRole('link')).toHaveLength(0);
  expect(within(preview).queryAllByRole('textbox')).toHaveLength(0);
  expect(fake.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
});

test("a draft that can't be saved says so in Preview, and Show what to fix opens the first error", async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.click(await screen.findByRole('tab', { name: 'Preview' }));
  expect(screen.getByText('Some fields need fixing before the preview can show your recipe.')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Show what to fix' }));
  expect(screen.getByRole('tab', { name: 'Basics' }).getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(box('Recipe name'));
});

test('Cancel on an unchanged draft leaves at once', async () => {
  fakeApi({});
  const { router } = renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await screen.findByRole('textbox', { name: 'Recipe name' });
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('Cancel with unsaved changes asks first; Keep editing stays, Discard changes leaves', async () => {
  fakeApi({});
  const { router } = renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  await userEvent.click(cancel);
  const dialog = await screen.findByRole('alertdialog', { name: 'Discard your changes?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(router.state.location.pathname).toBe('/recipes/new');
  expect((box('Recipe name') as HTMLInputElement).value).toBe('Bread');
  await userEvent.click(cancel);
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard changes' }),
  );
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes'));
});

test('leaving with unsaved changes by any route (the dock, the logo) asks with the same dialog', async () => {
  fakeApi({});
  const { router } = renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  void router.navigate({ to: '/recipes' });
  const dialog = await screen.findByRole('alertdialog', { name: 'Discard your changes?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(router.state.location.pathname).toBe('/recipes/new');
  expect((box('Recipe name') as HTMLInputElement).value).toBe('Bread');
  void router.navigate({ to: '/' });
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard changes' }),
  );
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
});

test('a saved draft leaves for the recipe without asking', async () => {
  fakeApi({ '/api/recipes': () => Response.json(recipe(1, 'Bread'), { status: 201 }) });
  const { router } = renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  await openTab('Method');
  await userEvent.type(box('Step 1'), 'Mix.');
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/recipes/${ID}`));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('signing out from an editor with unsaved changes leaves without asking', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/auth/get-session': () =>
      Response.json({ user: { id: '1', name: 'Ada Lovelace', role: 'user' }, session: {} }),
    '/api/auth/sign-out': () => Response.json({ success: true }),
  });
  const { router } = renderWithProviders(
    <>
      <AppHeader />
      <NewRecipePage />
    </>,
    { route: '/recipes/new' },
  );
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  await userEvent.click(await screen.findByRole('button', { name: 'Your account' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('the editor flags unsaved changes beside Save, and only once something changed', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await screen.findByRole('textbox', { name: 'Recipe name' });
  expect(screen.queryByText('Unsaved changes')).toBeNull();
  await userEvent.type(screen.getByRole('textbox', { name: 'Recipe name' }), 'B');
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
});

test('a shared recipe without a cover is not sent, and the Photos tab says why', async () => {
  const fake = fakeApi({
    [`/api/recipes/${ID}`]: () => Response.json({ ...recipe(3, 'Soup'), visibility: 'unlisted' }),
  });
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  await userEvent.click(await screen.findByRole('button', { name: 'Save recipe' }));
  expect(screen.getByRole('tab', { name: 'Photos' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByText(/A shared recipe needs a cover photo/)).toBeTruthy();
  expect(fake.requests.some((r) => r.method === 'PUT')).toBe(false);
});
