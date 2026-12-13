import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from '@/components/ui/sonner';
import { fakeApi, renderWithProviders } from '@/testing';
import { HistoryPage, VersionPage } from './HistoryPages';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const v = (version: number, changedFields: string[], name: string): Record<string, unknown> => ({
  version,
  editor: { name },
  dateCreated: `2026-12-0${version}T10:00:00.000Z`,
  changedFields,
});

test('versions newest first with editor, time and changes, each linking to its snapshot', async () => {
  fakeApi({
    [`/api/recipes/${ID}/versions`]: () => Response.json([v(2, ['name', 'recipeIngredient'], 'Ada'), v(1, [], 'Ada')]),
  });
  renderWithProviders(<HistoryPage recipeId={ID} />);
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(2);
  const [newest, first] = items as [HTMLElement, HTMLElement];
  expect(within(newest).getByRole('link', { name: 'Version 2' }).getAttribute('href')).toBe(`/recipes/${ID}/history/2`);
  expect(newest.textContent).toContain('Saved by Ada');
  expect(newest.textContent).toContain('Changed: Name, Ingredients');
  expect(newest.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-02T10:00:00.000Z');
  // Day before month (British), whatever the machine's own locale; 10:00 UTC is 2 Dec in every common time zone.
  expect(newest.querySelector('time')?.textContent).toMatch(/^2 Dec 2026/);
  expect(within(first).getByRole('link', { name: 'Version 1' })).toBeTruthy();
  expect(first.textContent).toContain('First version');
});

test('a snapshot is read-only, with no edit controls', async () => {
  fakeApi({
    [`/api/recipes/${ID}`]: () => Response.json({ id: ID, version: 1, visibility: 'private' }),
    [`/api/recipes/${ID}/versions/1`]: () =>
      Response.json({
        ...v(1, [], 'Ada'),
        document: {
          name: 'Old soup',
          description: null,
          image: null,
          gallery: [],
          recipeIngredient: [],
          recipeInstructions: [
            { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Boil.', image: null }] },
          ],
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
        },
      }),
  });
  renderWithProviders(<VersionPage recipeId={ID} version={1} />);
  expect(await screen.findByText('Old soup')).toBeTruthy();
  expect(screen.getAllByRole('heading', { level: 2 }).map((h: HTMLElement) => h.textContent)).toEqual([
    'Ingredients',
    'Method',
    'Diets and allergens',
  ]);
  expect(screen.getByText('Boil.')).toBeTruthy();
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
});

test("someone else's history says it can't be found, without a retry", async () => {
  fakeApi({ [`/api/recipes/${ID}/versions`]: () => Response.json({ error: 'Not found' }, { status: 404 }) });
  renderWithProviders(<HistoryPage recipeId={ID} />);
  expect((await screen.findByRole('alert')).textContent).toContain("This recipe doesn't exist");
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('a version number that does not exist says so, without a retry', async () => {
  fakeApi({ [`/api/recipes/${ID}/versions/99`]: () => Response.json({ error: 'Bad version' }, { status: 400 }) });
  renderWithProviders(<VersionPage recipeId={ID} version={99} />);
  expect((await screen.findByRole('alert')).textContent).toContain("This recipe doesn't exist");
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

const snapshot = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Old soup',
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
  ...over,
});

const restoreApi = (
  restore: () => Response,
  { visibility = 'private', gallery = [] as string[] } = {},
): ReturnType<typeof fakeApi> =>
  fakeApi({
    [`/api/recipes/${ID}`]: () => Response.json({ ...snapshot(), id: ID, version: 2, visibility }),
    [`/api/recipes/${ID}/versions/1`]: () => Response.json({ ...v(1, [], 'Ada'), document: snapshot({ gallery }) }),
    [`/api/recipes/${ID}/versions/2`]: () => Response.json({ ...v(2, [], 'Ada'), document: snapshot() }),
    [`/api/recipes/${ID}/versions/1/restore`]: restore,
  });

const restored = (version: number): Response =>
  Response.json({ ...snapshot(), id: ID, version, visibility: 'private' });

/** Opens version 1 beside a Toaster and presses Restore. */
async function pressRestore(): Promise<ReturnType<typeof renderWithProviders>> {
  const view = renderWithProviders(
    <>
      <VersionPage recipeId={ID} version={1} />
      <Toaster />
    </>,
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Restore this version' }));
  return view;
}

test('restoring an older version sends the current version, says so and goes to the recipe', async () => {
  const api = restoreApi(() => restored(3));
  const { router } = await pressRestore();
  expect(await screen.findByText('Restored version 1.')).toBeTruthy();
  const post = api.requests.find((r: Request) => r.method === 'POST') as Request;
  expect(new URL(post.url).pathname).toBe(`/api/recipes/${ID}/versions/1/restore`);
  expect(await post.json()).toEqual({ currentVersion: 2 });
  await waitFor(() => expect(router.state.location.pathname).toBe(`/recipes/${ID}`));
});

test('a restore that changes nothing says the recipe already matches', async () => {
  restoreApi(() => restored(2));
  await pressRestore();
  expect(await screen.findByText('Your recipe already matches version 1.')).toBeTruthy();
});

test('a photo that could not come back is reported, even when nothing else changed', async () => {
  restoreApi(() => restored(2), { gallery: ['7b0c9a52-0000-4c55-9d8e-2f7a1b6c4d10'] });
  await pressRestore();
  expect(await screen.findByText(/were left out: 1\./)).toBeTruthy();
});

test.each([
  [409, 'private', 'changed since you opened this page'],
  [400, 'private', "This version can't be restored."],
  [400, 'public', 'A shared recipe needs a cover photo'],
  [500, 'private', "Couldn't restore this version."],
])('a %i on a %s recipe says why', async (status: number, visibility: string, message: string) => {
  restoreApi(() => Response.json({ error: 'server text' }, { status }), { visibility });
  await pressRestore();
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain(message);
  if (visibility === 'private') expect(alert.textContent).not.toContain('cover');
});

test('the current version has no Restore button', async () => {
  const api = restoreApi(() => restored(2));
  renderWithProviders(<VersionPage recipeId={ID} version={2} />);
  await screen.findByText('Old soup');
  await waitFor(() => expect(api.requests.some((r: Request) => r.url.endsWith(`/recipes/${ID}`))).toBe(true));
  expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull();
});
