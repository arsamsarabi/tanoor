import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ApiError } from '@/api';
import { fakeApi } from '@/testing';
import {
  pagesItems,
  type RecipeEdit,
  useDeleteRecipe,
  useEditRecipe,
  useRecipe,
  useRecipes,
  useSetRecipeVisibility,
} from './recipes';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const STALE = 'This recipe changed since you opened it. Reload to see the latest version.';

function wrapper({ children }: { children: ReactNode }): ReactNode {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

test('a recipe the server will not show fails with ApiError 404', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => Response.json({ error: 'Not found' }, { status: 404 }) });
  const { result } = renderHook(() => useRecipe(ID), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toBeInstanceOf(ApiError);
  expect(result.current.error).toMatchObject({ status: 404 });
});

test('a stale edit surfaces 409 with the server message', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => Response.json({ error: STALE }, { status: 409 }) });
  const { result } = renderHook(() => useEditRecipe(ID), { wrapper });
  result.current.mutate({ version: 1 } as RecipeEdit);
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toMatchObject({ status: 409, message: STALE });
});

test('a visibility change refreshes the library', async () => {
  let library = 0;
  fakeApi({
    '/api/recipes': () => {
      library++;
      return Response.json({ items: [], nextOffset: null });
    },
    [`/api/recipes/${ID}/visibility`]: () => Response.json({ id: ID, visibility: 'unlisted' }),
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const shared = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => ({ list: useRecipes(), share: useSetRecipeVisibility(ID) }), {
    wrapper: shared,
  });
  await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
  result.current.share.mutate('unlisted');
  await waitFor(() => expect(library).toBe(2));
});

test('the library asks for each page by offset and sends the filters', async () => {
  const api = fakeApi({
    '/api/recipes': (req) => {
      const offset = new URL(req.url).searchParams.get('offset');
      return Response.json(
        offset === '0' ? { items: [{ id: 'a' }], nextOffset: 24 } : { items: [{ id: 'b' }], nextOffset: null },
      );
    },
  });
  const { result } = renderHook(() => useRecipes({ q: 'dal', ingredient: ['rice', 'peas'], favourite: true }), {
    wrapper,
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  await act(async () => {
    await result.current.fetchNextPage();
  });
  await waitFor(() => expect(pagesItems(result.current.data).map((r) => r.id)).toEqual(['a', 'b']));
  expect(result.current.hasNextPage).toBe(false);
  const first = new URL(api.requests[0]?.url ?? '').searchParams;
  expect(first.get('q')).toBe('dal');
  expect(first.getAll('ingredient')).toEqual(['rice', 'peas']);
  expect(first.get('favourite')).toBe('true');
});

test('a failed library load is an ApiError with the status', async () => {
  fakeApi({ '/api/recipes': () => Response.json({ error: 'down' }, { status: 500 }) });
  const { result } = renderHook(() => useRecipes(), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toMatchObject({ status: 500 });
});

test('a visibility change or a delete also refreshes Explore and the filing lists', async () => {
  let explore = 0;
  let filing = 0;
  fakeApi({
    '/api/explore': () => {
      explore++;
      return Response.json({ items: [], nextOffset: null });
    },
    '/api/tags': () => {
      filing++;
      return Response.json([]);
    },
    [`/api/recipes/${ID}/visibility`]: () => Response.json({ id: ID, visibility: 'private' }),
    [`/api/recipes/${ID}`]: () => new Response(null, { status: 204 }),
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const shared = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { useExplore } = await import('@/hooks/explore');
  const { useTags } = await import('@/hooks/organisation');
  const { result } = renderHook(
    () => ({ ex: useExplore({}), tags: useTags(), share: useSetRecipeVisibility(ID), del: useDeleteRecipe(ID) }),
    { wrapper: shared },
  );
  await waitFor(() => expect([explore, filing]).toEqual([1, 1]));
  result.current.share.mutate('private');
  await waitFor(() => expect([explore, filing]).toEqual([2, 2]));
  result.current.del.mutate();
  await waitFor(() => expect([explore, filing]).toEqual([3, 3]));
});
