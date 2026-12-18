import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { routeTree } from '@/routeTree.gen';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { FamilyTreePage } from './FamilyTreePage';

const ROOT = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const [GRAN, CHILD, GRAND] = ['a1', 'b2', 'c3'].map((s) => `${s}0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10`) as [
  string,
  string,
  string,
];
const node = (id: string, name: string, parentId: string | null, relation: string): Record<string, unknown> => ({
  id,
  name,
  author: { name: 'Ada', handle: null },
  parentId,
  relation,
});
const family = (truncated = false): Record<string, unknown> => ({
  nodes: [
    node(GRAN, 'Gran dal', null, 'ancestor'),
    node(ROOT, 'My dal', GRAN, 'self'),
    node(CHILD, 'Spicy dal', ROOT, 'adaptation'),
    node(GRAND, 'Spicier dal', CHILD, 'adaptation'),
    node('d4', 'Mild dal', ROOT, 'adaptation'),
  ],
  truncated,
});

test('shows the family nested, links every other recipe, and marks this one in words', async () => {
  fakeApi({ [`/api/lineage/recipes/${ROOT}`]: () => Response.json(family()) });
  renderWithProviders(<FamilyTreePage recipeId={ROOT} />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Family tree' })).toBeTruthy();
  const tree = await screen.findByRole('list', { name: 'Family tree' });
  expect(within(tree).getByRole('link', { name: 'Gran dal' }).getAttribute('href')).toBe(`/recipes/${GRAN}`);
  expect(within(tree).getByRole('link', { name: 'Spicier dal' }).getAttribute('href')).toBe(`/recipes/${GRAND}`);
  // The recipe being looked at is text, marked as the current page, and says so without colour.
  expect(within(tree).queryByRole('link', { name: 'My dal' })).toBeNull();
  const here = within(tree).getByText('My dal');
  expect(here.getAttribute('aria-current')).toBe('page');
  expect(here.parentElement?.textContent).toContain('This recipe');
  expect(within(tree).getByText('Spicy dal').parentElement?.textContent).toContain('Adaptation');
  expect(within(tree).getByText('Gran dal').parentElement?.textContent).toContain('Earlier recipe');
  // Nested lists: the grandchild sits inside the child's item.
  const childItem = within(tree).getByRole('link', { name: 'Spicy dal' }).closest('li') as HTMLElement;
  expect(within(childItem).getByRole('link', { name: 'Spicier dal' })).toBeTruthy();
  expect(screen.queryByText(/not shown here/)).toBeNull();
});

test('says there is more when the server cut the tree', async () => {
  fakeApi({ [`/api/lineage/recipes/${ROOT}`]: () => Response.json(family(true)) });
  renderWithProviders(<FamilyTreePage recipeId={ROOT} />);
  expect(await screen.findByText('More recipes in this family are not shown here.')).toBeTruthy();
});

test('a branch folds with the keyboard, its button naming what it hides and how many', async () => {
  fakeApi({ [`/api/lineage/recipes/${ROOT}`]: () => Response.json(family()) });
  renderWithProviders(<FamilyTreePage recipeId={ROOT} />);
  const hide = await screen.findByRole('button', { name: 'Hide the adaptation of Spicy dal' });
  expect(hide.getAttribute('aria-expanded')).toBe('true');
  // Every button and link on the way is a tab stop; focus the button and press Enter.
  hide.focus();
  await userEvent.keyboard('{Enter}');
  const show = screen.getByRole('button', { name: 'Show the adaptation of Spicy dal' });
  expect(show.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('link', { name: 'Spicier dal' })).toBeNull();
  await userEvent.keyboard(' ');
  expect(screen.getByRole('link', { name: 'Spicier dal' })).toBeTruthy();
  // Plural wording for a branch with two adaptations.
  expect(screen.getByRole('button', { name: 'Hide the 2 adaptations of My dal' })).toBeTruthy();
});

test('a recipe the viewer may not read is "not found", and a failure offers Try again', async () => {
  fakeApi({ [`/api/lineage/recipes/${ROOT}`]: () => jsonError(404, 'Recipe not found') });
  const first = renderWithProviders(<FamilyTreePage recipeId={ROOT} />);
  expect(await screen.findByText(/doesn't exist/)).toBeTruthy();
  first.unmount();
  fakeApi({ [`/api/lineage/recipes/${ROOT}`]: () => jsonError(500, 'boom') });
  renderWithProviders(<FamilyTreePage recipeId={ROOT} />);
  expect(await screen.findByRole('button', { name: /try again/i })).toBeTruthy();
});

test('the deep link /recipes/:id/family opens the tree for a signed-out visitor', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/auth/get-session': signedOut,
    [`/api/lineage/recipes/${ROOT}`]: () => Response.json(family()),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [`/recipes/${ROOT}/family`] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('link', { name: 'Spicy dal' })).toBeTruthy();
  expect(router.state.location.pathname).toBe(`/recipes/${ROOT}/family`);
});
