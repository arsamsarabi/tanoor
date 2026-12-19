import { expect, mock, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';

// The canvas export is the browser boundary happy-dom can't run.
mock.module('@/lib/photo', () => ({
  cropToBlob: async (): Promise<Blob> => new Blob([new Uint8Array(64)], { type: 'image/webp' }),
}));
const { EditRecipePage } = await import('./EditorPages');

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const STEP = '5d2e8f61-0a4b-4c3d-9e7f-1b2c3d4e5f60';
const [G1, G2, S1, NEW] = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
];

const recipe = (): Record<string, unknown> => ({
  id: ID,
  name: 'Soup',
  description: null,
  image: null,
  gallery: [G1, G2],
  recipeIngredient: [],
  recipeInstructions: [{ name: null, itemListElement: [{ id: STEP, text: 'Boil.', image: S1 }] }],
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
  version: 2,
  isOwner: true,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
});

/** The recipe, every photo ready, uploads answering NEW; returns the sent PUT body. */
function api(): () => Promise<Record<string, unknown>> {
  const media = (id: string): Response => Response.json({ id, state: 'ready', width: 8, height: 6, failure: null });
  const fake = fakeApi({
    [`/api/recipes/${ID}`]: (req: Request) =>
      Response.json(req.method === 'PUT' ? { ...recipe(), version: 3 } : recipe()),
    '/api/media': () =>
      Response.json({ id: NEW, state: 'pending', width: 8, height: 6, failure: null }, { status: 201 }),
    ...Object.fromEntries([G1, G2, S1, NEW].map((id) => [`/api/media/${id}`, () => media(id)])),
  });
  return async () => {
    await waitFor(() => expect(fake.requests.some((r) => r.method === 'PUT')).toBe(true));
    return (await fake.requests.find((r) => r.method === 'PUT')?.json()) as Record<string, unknown>;
  };
}

const open = async (tab: string): Promise<void> => {
  renderWithProviders(<EditRecipePage recipeId={ID} />, { route: `/recipes/${ID}/edit` });
  await userEvent.click(await screen.findByRole('tab', { name: tab }));
};
const save = (): Promise<void> => userEvent.click(screen.getByRole('button', { name: 'Save recipe' }));

test('a cover added on the Photos tab is saved with the recipe', async () => {
  const sent = api();
  await open('Photos');
  const input = document.querySelector<HTMLInputElement>('[role="tabpanel"]:not([hidden]) input[type="file"]');
  if (!input) throw new Error('no cover chooser');
  await userEvent.upload(input, new File([new Uint8Array(8)], 'soup.jpg', { type: 'image/jpeg' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Use photo' }));
  await screen.findByRole('button', { name: 'Remove photo' });
  await save();
  expect((await sent()).image).toBe(NEW);
});

test('moving a gallery photo keeps the ids, in the new order', async () => {
  const sent = api();
  await open('Photos');
  await userEvent.click(await screen.findByRole('button', { name: 'Move photo 1 down' }));
  await save();
  expect((await sent()).gallery).toEqual([G2, G1]);
});

test('removing a step photo sends no photo for that step, and leaves the rest', async () => {
  const sent = api();
  await open('Method');
  await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
  await save();
  const body = await sent();
  expect(body.recipeInstructions).toEqual([
    { name: null, itemListElement: [{ id: STEP, text: 'Boil.', image: null }] },
  ]);
  expect(body.gallery).toEqual([G1, G2]);
});

test('an untouched save sends the photos back as they were', async () => {
  const sent = api();
  await open('Photos');
  await save();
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
  } = recipe();
  expect(await sent()).toEqual(stored);
});

test('a step photo whose upload ends after the step text changed keeps both', async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const media = (id: string): Response => Response.json({ id, state: 'ready', width: 8, height: 6, failure: null });
  const fake = fakeApi({
    [`/api/recipes/${ID}`]: (req: Request) =>
      Response.json(req.method === 'PUT' ? { ...recipe(), version: 3 } : recipe()),
    '/api/media': async () => {
      await gate;
      return Response.json({ id: NEW, state: 'pending', width: 8, height: 6, failure: null }, { status: 201 });
    },
    ...Object.fromEntries([G1, G2, S1, NEW].map((id) => [`/api/media/${id}`, () => media(id)])),
  });
  await open('Method');
  await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
  const input = document.querySelector<HTMLInputElement>('[role="tabpanel"]:not([hidden]) input[type="file"]');
  if (!input) throw new Error('no step chooser');
  await userEvent.upload(input, new File([new Uint8Array(8)], 'soup.jpg', { type: 'image/jpeg' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Use photo' }));
  // The upload is still pending: the cook keeps writing.
  await userEvent.type(screen.getByRole('textbox', { name: 'Step 1' }), ' Salt.');
  release();
  await screen.findByRole('button', { name: 'Remove photo' });
  await save();
  await waitFor(() => expect(fake.requests.some((r) => r.method === 'PUT')).toBe(true));
  const body = (await fake.requests.find((r) => r.method === 'PUT')?.json()) as {
    recipeInstructions: { itemListElement: { text: string; image: string | null }[] }[];
  };
  expect(body.recipeInstructions[0]?.itemListElement[0]).toMatchObject({ text: 'Boil. Salt.', image: NEW });
});
