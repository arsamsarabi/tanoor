import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { useState } from 'react';
import type { RecipeFilters as Filters } from '@/schemas';
import { renderWithProviders } from '@/testing';
import { RecipeFilters } from './RecipeFilters';

const CAT = '0b6f3a52-6f1e-4c55-9d43-2f0d1f6f9a10';

/** Holds the filters like a page would, and records every change. */
function Harness({
  initial = {},
  mode = 'library',
  seen,
  count,
}: {
  readonly initial?: Filters;
  readonly mode?: 'library' | 'explore';
  readonly seen: Filters[];
  readonly count?: number;
}): ReactElement {
  const [filters, setFilters] = useState<Filters>(initial);
  return (
    <RecipeFilters
      mode={mode}
      filters={filters}
      resultCount={count}
      categories={[{ id: CAT, name: 'Mains' }]}
      onChange={(next: Filters): void => {
        seen.push(next);
        setFilters(next);
      }}
    />
  );
}

test('the search box has a label and applies after a pause, trimmed', async () => {
  const seen: Filters[] = [];
  renderWithProviders(<Harness seen={seen} />);
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Search recipes' }), ' dal ');
  expect(seen).toHaveLength(0);
  await waitFor(() => expect(seen).toEqual([{ q: 'dal' }]), { timeout: 1000 });
});

test('active filters are chips you can remove; Clear all empties them and the box', async () => {
  const seen: Filters[] = [];
  renderWithProviders(
    <Harness
      initial={{ q: 'dal', diet: ['VeganDiet'], ingredient: ['rice'], maxMinutes: 30, category: CAT }}
      seen={seen}
    />,
  );
  const chips = await screen.findByRole('list', { name: 'Active filters' });
  for (const name of ['Vegan', 'With rice', 'Up to 30 min', 'Mains'])
    expect(within(chips).getByText(name)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Filters (4)' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Remove filter: With rice' }));
  expect(seen.at(-1)?.ingredient).toBeUndefined();
  await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
  expect(seen.at(-1)).toEqual({});
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  expect(screen.queryByRole('list', { name: 'Active filters' })).toBeNull();
});

test('the sheet edits a draft and applies it together; the search text is kept', async () => {
  const seen: Filters[] = [];
  renderWithProviders(<Harness initial={{ q: 'dal' }} seen={seen} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Filters' }));
  const sheet = await screen.findByRole('dialog', { name: 'Filter recipes' });
  const ingredient = within(sheet).getByLabelText('Ingredient');
  await userEvent.type(ingredient, 'rice{Enter}');
  expect(within(sheet).getByRole('button', { name: 'Remove rice' })).toBeTruthy();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Choose diets' }));
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Vegan' }));
  await userEvent.keyboard('{Escape}');
  await userEvent.type(within(sheet).getByLabelText('Cuisine'), 'Indian');
  expect(seen).toHaveLength(0);
  await userEvent.click(within(sheet).getByRole('button', { name: 'Show recipes' }));
  expect(seen).toEqual([{ q: 'dal', ingredient: ['rice'], diet: ['VeganDiet'], cuisine: 'Indian' }]);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('library mode offers category, tag and favourites; Explore does not', async () => {
  const library = renderWithProviders(<Harness seen={[]} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Filters' }));
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByLabelText('Category')).toBeTruthy();
  expect(within(sheet).getByLabelText('Tag')).toBeTruthy();
  expect(within(sheet).getByRole('switch', { name: 'Favourites only' })).toBeTruthy();
  library.unmount();
  document.body.innerHTML = '';
  renderWithProviders(<Harness seen={[]} mode="explore" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Filters' }));
  const explore = await screen.findByRole('dialog');
  expect(within(explore).queryByLabelText('Category')).toBeNull();
  expect(within(explore).queryByRole('switch')).toBeNull();
});

test('the result count is a polite status line, empty until there is a count', async () => {
  const seen: Filters[] = [];
  const { unmount } = renderWithProviders(<Harness seen={seen} />);
  const status = await screen.findByRole('status');
  expect(status.getAttribute('aria-live')).toBe('polite');
  expect(status.textContent).toBe('');
  unmount();
  renderWithProviders(<Harness seen={seen} count={3} />);
  expect((await screen.findByRole('status')).textContent).toBe('Recipes shown: 3');
});
