import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders, signedOut } from '@/testing';
import { RecipePage } from './RecipePage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const C1 = '11111111-1111-4111-8111-111111111111';
const T1 = '22222222-2222-4222-8222-222222222222';
const K1 = '33333333-3333-4333-8333-333333333333';
const signedIn = (): Response => Response.json({ user: { id: '2', name: 'Bo', emailVerified: true }, session: {} });
const label = (id: string, name: string): Record<string, unknown> => ({ id, name, recipeCount: 1 });

const recipe = (isOwner: boolean): Record<string, unknown> => ({
  id: ID,
  name: 'Pancakes',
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
  isOwner,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
});

function show(
  isOwner: boolean,
  session = signedIn,
  collectionPost?: (req: Request) => Response,
  tags: () => Response = () =>
    Response.json([label(T1, 'quick'), label('44444444-4444-4444-8444-444444444444', 'slow')]),
  sharedCollections: Record<string, unknown>[] = [],
): ReturnType<typeof fakeApi> {
  return fakeApi({
    '/api/auth/get-session': session,
    [`/api/recipes/${ID}`]: () => Response.json(recipe(isOwner)),
    [`/api/recipes/${ID}/organisation`]: () =>
      Response.json({
        category: isOwner ? { id: C1, name: 'Dinner' } : null,
        tags: isOwner ? [{ id: T1, name: 'quick' }] : [],
        collections: [{ id: K1, name: 'Weeknights' }],
        sharedCollections,
        isFavourite: false,
      }),
    [`/api/recipes/${ID}/labels`]: () => Response.json({}),
    [`/api/recipes/${ID}/favourite`]: () => new Response(null, { status: 204 }),
    '/api/categories': (req: Request) => (collectionPost ? collectionPost(req) : Response.json([label(C1, 'Dinner')])),
    '/api/tags': tags,
    '/api/collections': (req: Request) =>
      collectionPost && req.method === 'POST' ? collectionPost(req) : Response.json([label(K1, 'Weeknights')]),
    [`/api/collections/${K1}/recipes/${ID}`]: () => new Response(null, { status: 204 }),
  });
}

async function openOrganise(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Organise' }));
}

test('the owner sees category and tags as text, plus Organise with labels and collections', async () => {
  show(true);
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect(await screen.findByText('Category: Dinner · Tags: quick')).toBeTruthy();
  await openOrganise();
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByRole('combobox', { name: 'Category' })).toBeTruthy();
  expect((within(sheet).getByRole('checkbox', { name: 'quick' }) as HTMLElement).getAttribute('aria-checked')).toBe(
    'true',
  );
  expect(
    (within(sheet).getByRole('checkbox', { name: 'Weeknights' }) as HTMLElement).getAttribute('aria-checked'),
  ).toBe('true');
});

test('a non-owner gets collections and favourite only, never the owner labels', async () => {
  show(false);
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect(await screen.findByRole('button', { name: 'Add to favourites' })).toBeTruthy();
  await openOrganise();
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByRole('checkbox', { name: 'Weeknights' })).toBeTruthy();
  expect(within(sheet).queryByRole('combobox', { name: 'Category' })).toBeNull();
  expect(within(sheet).queryByRole('checkbox', { name: 'quick' })).toBeNull();
  expect(screen.queryByText(/^Category:/)).toBeNull();
});

test('a signed-out viewer sees no favourite or Organise', async () => {
  show(false, signedOut);
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  await screen.findByRole('link', { name: /Sign in/ });
  expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull();
  expect(screen.queryByRole('button', { name: /favourites/ })).toBeNull();
});

test('toggling a collection saves at once', async () => {
  const fake = show(false);
  renderWithProviders(<RecipePage recipeId={ID} />);
  await openOrganise();
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Weeknights' }));
  await waitFor(() =>
    expect(fake.requests.some((r: Request) => r.method === 'DELETE' && r.url.includes('/collections/'))).toBe(true),
  );
});

test('a shared collection you may write to has its own checkbox', async () => {
  const K2 = '55555555-5555-4555-8555-555555555555';
  const fake = show(false, signedIn, undefined, undefined, [
    { id: K2, name: 'Family', ownerName: 'Ada', holds: false },
  ]);
  renderWithProviders(<RecipePage recipeId={ID} />);
  await openOrganise();
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Family, by Ada' }));
  await waitFor(() =>
    expect(fake.requests.some((r: Request) => r.method === 'PUT' && r.url.includes(`/collections/${K2}/`))).toBe(true),
  );
});

test('a duplicate new-collection name is a field error', async () => {
  show(false, signedIn, () => jsonError(409, 'exists'));
  renderWithProviders(<RecipePage recipeId={ID} />);
  await openOrganise();
  const sheet = await screen.findByRole('dialog');
  await userEvent.type(within(sheet).getByRole('textbox', { name: 'New collection' }), 'Weeknights');
  await userEvent.click(within(sheet).getByRole('button', { name: 'Add collection' }));
  expect(await within(sheet).findByText('You already have a collection with this name.')).toBeTruthy();
});

test('each section waits for its list, then shows its empty copy; a failed list offers a retry', async () => {
  let tagCalls = 0;
  show(true, signedIn, undefined, (): Response => {
    tagCalls++;
    return tagCalls === 1 ? jsonError(500, 'down') : Response.json([]);
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await openOrganise();
  const sheet = await screen.findByRole('dialog');
  // The tags list failed: no "No tags yet" claim, a retry instead.
  expect(await within(sheet).findByText("Couldn't load your tags.")).toBeTruthy();
  expect(within(sheet).queryByText(/No tags yet/)).toBeNull();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Try again' }));
  expect(await within(sheet).findByText(/No tags yet/)).toBeTruthy();
});
