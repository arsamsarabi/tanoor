import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from '@/components/ui/sonner';
import { fakeApi, renderWithProviders } from '@/testing';
import { EditRecipePage, NewRecipePage } from './EditorPages';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const STALE = 'This recipe changed since you opened it. Reload to see the latest version.';
const box = (name: string): HTMLElement => screen.getByRole('textbox', { name });

const recipe = (version: number, name: string): Record<string, unknown> => ({
  id: ID,
  name,
  description: null,
  image: null,
  recipeIngredient: [],
  recipeInstructions: [{ name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Boil.' }] }],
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
  await userEvent.type(box('Amount, ingredient 1'), '1 1/2');
  await userEvent.type(box('Unit, ingredient 1'), 'cups');
  await userEvent.type(box('Name, ingredient 1'), 'flour');
  await userEvent.type(box('Preparation, ingredient 1'), 'sifted');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Optional, ingredient 1' }));
  await userEvent.type(box('Prep time (minutes)'), '90');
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
  expect(await screen.findByText(/labels come from the recipe's author\. They are not a guarantee/)).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Suitable for' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Vegan' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Peanuts' })).toBeTruthy();
});

test('a bad amount shows on its field and takes focus; nothing is sent', async () => {
  const fake = fakeApi({});
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Recipe name' }), 'Bread');
  await userEvent.type(box('Name, ingredient 1'), 'flour');
  await userEvent.type(box('Amount, ingredient 1'), 'lots');
  await userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));
  expect(screen.getByText('Enter an amount such as 2, 1 1/2, ½ or 2-3.')).toBeTruthy();
  expect(document.activeElement).toBe(box('Amount, ingredient 1'));
  expect(box('Amount, ingredient 1').getAttribute('aria-invalid')).toBe('true');
  expect(fake.requests.filter((r) => r.method === 'POST')).toHaveLength(0);
});

test('steps reorder with labelled Move buttons', async () => {
  renderWithProviders(<NewRecipePage />, { route: '/recipes/new' });
  await userEvent.type(await screen.findByRole('textbox', { name: 'Step 1' }), 'First');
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
  expect(sent.version).toBe(3);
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
  await userEvent.click(await screen.findByRole('button', { name: 'Add ingredient' }));
  await userEvent.click(screen.getAllByRole('button', { name: 'Add an alternative' })[0] as HTMLElement);
  expect(box('Amount, ingredient 2')).toBeTruthy();
  expect(box('Amount, ingredient 1, alternative 1')).toBeTruthy();
  expect(screen.getAllByText('Such as 2, 1 1/2, ½ or 2-3.')).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Remove ingredient 1' }));
  expect(document.activeElement?.textContent).toBe('Ingredient 1');
  await userEvent.click(screen.getByRole('button', { name: 'Remove ingredient 1' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add ingredient' }));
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
