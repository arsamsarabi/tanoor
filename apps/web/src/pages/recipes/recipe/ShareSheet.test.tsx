import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { RecipePage } from './RecipePage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const URL_ = `http://localhost:3000/recipes/${ID}`;

const recipe = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: ID,
  name: 'Soup',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [],
  recipeYield: null,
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

function open(over: Record<string, unknown>, refuse = false, social = false): ReturnType<typeof fakeApi> {
  const fake = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ social })),
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada' }, session: {} }),
    [`/api/recipes/${ID}`]: () => Response.json(recipe(over)),
    '/api/households': () => Response.json([]),
    [`/api/grants/recipe/${ID}`]: () => Response.json([]),
    [`/api/recipes/${ID}/visibility`]: async (req: Request) =>
      refuse
        ? Response.json({ error: 'Add a cover before sharing this recipe.' }, { status: 400 })
        : Response.json(recipe({ ...over, ...(await req.json()) })),
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  return fake;
}

test('without a cover, Unlisted and Public can still be chosen', async () => {
  open({});
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  for (const name of ['Unlisted', 'Public']) {
    expect((within(dialog).getByRole('radio', { name }) as HTMLButtonElement).disabled).toBe(false);
  }
});

test('a hidden recipe says so and offers no link to copy', async () => {
  open({ image: 'media-1', visibility: 'public', hidden: true });
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  expect(within(dialog).getByText(/its link opens for nobody but you/)).toBeTruthy();
  expect(within(dialog).queryByRole('textbox', { name: 'Link to this recipe' })).toBeNull();
});

test('with a cover, Unlisted saves, announces it and shows the link to copy', async () => {
  const fake = open({ image: 'media-1' });
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  await userEvent.click(within(dialog).getByRole('radio', { name: 'Unlisted' }));
  await waitFor(() => expect(within(dialog).getByText('Saved.').getAttribute('role')).toBe('status'));
  expect(await fake.requests.find((r) => r.method === 'PUT')?.json()).toEqual({ visibility: 'unlisted' });
  expect(within(dialog).getByRole('radio', { name: 'Unlisted' }).getAttribute('aria-checked')).toBe('true');
  expect((within(dialog).getByRole('textbox', { name: 'Link to this recipe' }) as HTMLInputElement).value).toBe(URL_);
  expect(within(dialog).getByRole('button', { name: 'Copy link' })).toBeTruthy();
});

test('a server refusal is shown as an alert', async () => {
  open({ image: 'media-1' }, true);
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  await userEvent.click(within(dialog).getByRole('radio', { name: 'Public' }));
  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    "Couldn't change who can see this recipe. Try again.",
  );
  expect(within(dialog).getByRole('status').textContent).toBe('');
});

test('the checklist warns about a missing cover and description, and still lets the recipe go public', async () => {
  const fake = open({});
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  const list = within(dialog).getByRole('region', { name: "Before it's public" });
  expect(within(list).getByText(/No cover photo yet/)).toBeTruthy();
  expect(within(list).getByText(/No description yet/)).toBeTruthy();
  expect(within(list).getByText('Readers see you as the author.')).toBeTruthy();
  await userEvent.click(within(dialog).getByRole('radio', { name: 'Public' }));
  await waitFor(() => expect(fake.requests.some((r) => r.method === 'PUT')).toBe(true));
});

test('with a cover, a description and an import source, the checklist has nothing to warn about', async () => {
  open({ image: 'media-1', description: 'Thin ones.', isBasedOnUrl: 'https://www.example.com/soup' });
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const list = within(await screen.findByRole('dialog', { name: 'Share Soup' })).getByRole('region', {
    name: "Before it's public",
  });
  expect(within(list).queryByText(/No cover photo yet|No description yet/)).toBeNull();
  expect(within(list).getByText('Readers see that it came from www.example.com.')).toBeTruthy();
});

test('Followers is offered only while the instance has social on, or when the recipe already uses it', async () => {
  open({}, false, false);
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const off = await screen.findByRole('dialog', { name: 'Share Soup' });
  expect(within(off).queryByRole('radio', { name: 'Followers' })).toBeNull();
});

test('with social on, Followers saves and offers the link', async () => {
  const fake = open({}, false, true);
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  await userEvent.click(await within(dialog).findByRole('radio', { name: 'Followers' }));
  await waitFor(() => expect(fake.requests.some((r) => r.method === 'PUT')).toBe(true));
  expect(await fake.requests.find((r) => r.method === 'PUT')?.json()).toEqual({ visibility: 'followers' });
});
