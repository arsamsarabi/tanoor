import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { offline } from '@/services';
import { fakeApi, renderWithProviders } from '@/testing';
import { RecipePage } from './RecipePage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const recipe = (over: Record<string, unknown> = {}): Schemas['Recipe'] =>
  ({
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
    isOwner: true,
    isBasedOn: null,
    isBasedOnUrl: null,
    unverifiedFields: [],
    unparsedIngredientIds: [],
    dateCreated: '2026-12-06T10:00:00.000Z',
    dateModified: '2026-12-06T10:00:00.000Z',
    datePublished: null,
    ...over,
  }) as unknown as Schemas['Recipe'];
const signedIn = (): Response => Response.json({ user: { id: 'u1', name: 'Ada', emailVerified: true }, session: {} });

beforeEach(async () => {
  await offline.wipe();
});
afterEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

test('online: opening a recipe saves it, and Keep offline pins it (aria-pressed)', async () => {
  fakeApi({
    '/api/auth/get-session': signedIn,
    [`/api/recipes/${ID}`]: () => Response.json(recipe()),
    [`/api/recipes/${ID}/cooking-note`]: () => Response.json({ text: '', dateModified: null }),
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  const keep = await screen.findByRole('button', { name: 'Keep offline' });
  await waitFor(() => expect((keep as HTMLButtonElement).disabled).toBe(false));
  expect(keep.getAttribute('aria-pressed')).toBe('false');
  await userEvent.click(keep);
  await waitFor(() => expect(keep.getAttribute('aria-pressed')).toBe('true'));
  expect((await offline.get('u1', ID))?.pinned).toBe(true);
});

test('a visitor has no Keep offline', async () => {
  fakeApi({
    '/api/auth/get-session': () => Response.json(null),
    [`/api/recipes/${ID}`]: () => Response.json(recipe()),
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  expect(screen.queryByRole('button', { name: 'Keep offline' })).toBeNull();
});

test('offline: the snapshot opens, Edit is disabled and says why, Cook still works', async () => {
  await offline.noteSession('u1');
  await offline.save({ userId: 'u1', recipe: recipe() });
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  fakeApi({
    '/api/auth/get-session': () => {
      throw new TypeError('Failed to fetch');
    },
    [`/api/recipes/${ID}`]: () => {
      throw new TypeError('Failed to fetch');
    },
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  const edit = (await screen.findByRole('button', { name: 'Edit' })) as HTMLButtonElement;
  expect(edit.disabled).toBe(true);
  const why = document.getElementById(edit.getAttribute('aria-describedby') as string);
  expect(why?.textContent).toContain('need a connection');
  expect(screen.getByRole('link', { name: 'Cook' })).toBeTruthy();
});

test('Keep offline says why it is disabled while the recipe has not been saved yet', async () => {
  fakeApi({
    '/api/auth/get-session': signedIn,
    [`/api/recipes/${ID}`]: () => Response.json(recipe()),
    [`/api/recipes/${ID}/cooking-note`]: () => Response.json({ text: '', dateModified: null }),
  });
  await offline.wipe();
  renderWithProviders(<RecipePage recipeId={ID} />);
  const keep = (await screen.findByRole('button', { name: 'Keep offline' })) as HTMLButtonElement;
  const reason = keep.disabled ? document.getElementById(keep.getAttribute('aria-describedby') ?? '') : null;
  // Either still waiting (with its reason) or already saved (enabled): never disabled without one.
  expect(keep.disabled ? reason?.textContent : 'enabled').toMatch(/ready once|enabled/);
});
