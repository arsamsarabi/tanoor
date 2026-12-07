import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { RecipePage } from './RecipePage';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const URL_ = `http://localhost:3000/recipes/${ID}`;

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
});

const recipe = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: ID,
  name: 'Soup',
  description: null,
  image: null,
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
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
  ...over,
});

function open(over: Record<string, unknown>, refuse = false): ReturnType<typeof fakeApi> {
  const fake = fakeApi({
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada' }, session: {} }),
    [`/api/recipes/${ID}`]: () => Response.json(recipe(over)),
    [`/api/recipes/${ID}/visibility`]: async (req: Request) =>
      refuse
        ? Response.json({ error: 'Add a cover before sharing this recipe.' }, { status: 400 })
        : Response.json(recipe({ ...over, ...(await req.json()) })),
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  return fake;
}

test('without a cover, Unlisted and Public are disabled with the reason', async () => {
  open({});
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  for (const name of ['Unlisted', 'Public']) {
    const radio = within(dialog).getByRole('radio', { name });
    expect((radio as HTMLButtonElement).disabled).toBe(true);
    const ids = radio.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(ids.map((id: string) => document.getElementById(id)?.textContent).join(' ')).toContain(
      'Add a cover photo to share',
    );
  }
  expect((within(dialog).getByRole('radio', { name: 'Private' }) as HTMLButtonElement).disabled).toBe(false);
  expect(within(dialog).queryByRole('textbox', { name: 'Link to this recipe' })).toBeNull();
});

test('with a cover, Unlisted saves, announces it and shows the link to copy', async () => {
  let copied = '';
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (s: string): Promise<void> => {
        copied = s;
      },
    },
    configurable: true,
  });
  const fake = open({ image: 'media-1' });
  await userEvent.click(await screen.findByRole('button', { name: 'Share' }));
  const dialog = await screen.findByRole('dialog', { name: 'Share Soup' });
  await userEvent.click(within(dialog).getByRole('radio', { name: 'Unlisted' }));
  await waitFor(() => expect(within(dialog).getByRole('status').textContent).toBe('Saved.'));
  expect(await fake.requests.find((r) => r.method === 'PUT')?.json()).toEqual({ visibility: 'unlisted' });
  expect(within(dialog).getByRole('radio', { name: 'Unlisted' }).getAttribute('aria-checked')).toBe('true');
  expect((within(dialog).getByRole('textbox', { name: 'Link to this recipe' }) as HTMLInputElement).value).toBe(URL_);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }));
  await waitFor(() => expect(within(dialog).getByRole('status').textContent).toBe('Link copied.'));
  expect(copied).toBe(URL_);
  // Only the status line announces it: the button's name stays Copy link while its text reads Copied.
  const button = within(dialog).getByRole('button', { name: 'Copy link' });
  expect(button.textContent).toBe('Copied');
  await waitFor(() => expect(button.textContent).toBe('Copy link'), { timeout: 3000 });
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
