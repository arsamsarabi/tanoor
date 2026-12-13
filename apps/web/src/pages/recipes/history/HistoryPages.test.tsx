import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
    [`/api/recipes/${ID}/versions`]: () => Response.json([v(1, [], 'Ada')]),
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

const restoreApi = (restore: () => Response): ReturnType<typeof fakeApi> =>
  fakeApi({
    [`/api/recipes/${ID}/versions`]: () => Response.json([v(2, ['name'], 'Ada'), v(1, [], 'Ada')]),
    [`/api/recipes/${ID}/versions/1`]: () => Response.json({ ...v(1, [], 'Ada'), document: snapshot() }),
    [`/api/recipes/${ID}/versions/2`]: () => Response.json({ ...v(2, [], 'Ada'), document: snapshot() }),
    [`/api/recipes/${ID}/versions/1/restore`]: restore,
  });

test('restoring an older version sends the current version', async () => {
  const api = restoreApi(() => Response.json({ ...snapshot(), id: ID, version: 3 }));
  renderWithProviders(<VersionPage recipeId={ID} version={1} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Restore this version' }));
  await waitFor(() => expect(api.requests.some((r: Request) => r.method === 'POST')).toBe(true));
  const post = api.requests.find((r: Request) => r.method === 'POST') as Request;
  expect(new URL(post.url).pathname).toBe(`/api/recipes/${ID}/versions/1/restore`);
  expect(await post.json()).toEqual({ currentVersion: 2 });
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a stale restore says so', async () => {
  restoreApi(() => Response.json({ error: 'Stale' }, { status: 409 }));
  renderWithProviders(<VersionPage recipeId={ID} version={1} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Restore this version' }));
  expect((await screen.findByRole('alert')).textContent).toContain('changed since you opened this page');
});

test('the current version has no Restore button', async () => {
  const api = restoreApi(() => Response.json({}));
  renderWithProviders(<VersionPage recipeId={ID} version={2} />);
  await screen.findByText('Old soup');
  await waitFor(() => expect(api.requests.some((r: Request) => r.url.endsWith('/versions'))).toBe(true));
  expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull();
});
