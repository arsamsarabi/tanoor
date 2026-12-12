import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fakeApi } from '@/testing';
import { useCategories, useCreateTag, useDeleteCollection, useRenameCategory } from './organisation';
import {
  useAddToCollection,
  useLabelEditor,
  useRecipeOrganisation,
  useSetRecipeLabels,
  useToggleFavourite,
} from './recipe-organisation';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const CAT = '0b6f3a52-6f1e-4c55-9d43-2f0d1f6f9a10';
const qc = (): QueryClient =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const wrap =
  (client: QueryClient) =>
  ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

test("a list is loading, then the cook's categories; a failure keeps its status", async () => {
  fakeApi({ '/api/categories': () => Response.json([{ id: CAT, name: 'Mains', recipeCount: 2 }]) });
  const { result } = renderHook(() => useCategories(), { wrapper: wrap(qc()) });
  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.data).toEqual([{ id: CAT, name: 'Mains', recipeCount: 2 }]));

  fakeApi({ '/api/categories': () => Response.json({ error: 'no' }, { status: 403 }) });
  const failed = renderHook(() => useCategories(), { wrapper: wrap(qc()) });
  await waitFor(() => expect(failed.result.current.error).toMatchObject({ status: 403 }));
});

test('creating a tag, renaming a category and deleting a collection use their own routes and refresh the lists', async () => {
  let lists = 0;
  const api = fakeApi({
    '/api/categories': () => {
      lists++;
      return Response.json([]);
    },
    '/api/tags': () => Response.json({ id: CAT, name: 'Quick', recipeCount: 0 }, { status: 201 }),
    [`/api/categories/${CAT}`]: () => Response.json({ id: CAT, name: 'Dinner', recipeCount: 0 }),
    [`/api/collections/${CAT}`]: () => new Response(null, { status: 204 }),
  });
  const client = qc();
  const { result } = renderHook(
    () => ({ list: useCategories(), tag: useCreateTag(), rename: useRenameCategory(), del: useDeleteCollection() }),
    { wrapper: wrap(client) },
  );
  await waitFor(() => expect(lists).toBe(1));
  result.current.tag.mutate('Quick');
  await waitFor(() => expect(lists).toBe(2));
  result.current.rename.mutate({ id: CAT, name: 'Dinner' });
  await waitFor(() => expect(lists).toBe(3));
  result.current.del.mutate(CAT);
  await waitFor(() => expect(lists).toBe(4));
  const sent = api.requests.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${new URL(r.url).pathname}`);
  expect(sent).toEqual(['POST /api/tags', `PATCH /api/categories/${CAT}`, `DELETE /api/collections/${CAT}`]);
});

test('a duplicate name is a 409 the caller can show', async () => {
  fakeApi({ '/api/tags': () => Response.json({ error: 'Already used' }, { status: 409 }) });
  const { result } = renderHook(() => useCreateTag(), { wrapper: wrap(qc()) });
  result.current.mutate('Quick');
  await waitFor(() => expect(result.current.error).toMatchObject({ status: 409, message: 'Already used' }));
});

test("a recipe's organisation loads, and setting labels refreshes it", async () => {
  let reads = 0;
  const api = fakeApi({
    [`/api/recipes/${ID}/organisation`]: () => {
      reads++;
      return Response.json({ category: null, tags: [], collections: [], isFavourite: false });
    },
    [`/api/recipes/${ID}/labels`]: () =>
      Response.json({ category: { id: CAT, name: 'Mains' }, tags: [], collections: [], isFavourite: false }),
  });
  const { result } = renderHook(() => ({ org: useRecipeOrganisation(ID), labels: useSetRecipeLabels(ID) }), {
    wrapper: wrap(qc()),
  });
  await waitFor(() => expect(result.current.org.data?.isFavourite).toBe(false));
  result.current.labels.mutate({ categoryId: CAT, tagIds: [] });
  await waitFor(() => expect(reads).toBe(2));
  const put = api.requests.find((r) => r.method === 'PUT');
  expect(await put?.json()).toEqual({ categoryId: CAT, tagIds: [] });
});

test('favouriting flips the heart in cached lists at once and sends PUT or DELETE; collection membership refreshes lists', async () => {
  let library = 0;
  const api = fakeApi({
    '/api/recipes': () => {
      library++;
      return Response.json({ items: [{ id: ID, isFavourite: false }], nextOffset: null });
    },
    [`/api/recipes/${ID}/favourite`]: () => new Response(null, { status: 204 }),
    [`/api/collections/${CAT}/recipes/${ID}`]: () => new Response(null, { status: 204 }),
  });
  const client = qc();
  const { useRecipes } = await import('@/hooks/recipes');
  const { result } = renderHook(() => ({ list: useRecipes(), fav: useToggleFavourite(), add: useAddToCollection() }), {
    wrapper: wrap(client),
  });
  await waitFor(() => expect(library).toBe(1));
  result.current.fav.mutate({ id: ID, favourite: true });
  await waitFor(() => expect(result.current.list.data?.pages[0]?.items[0]).toMatchObject({ isFavourite: true }));
  await waitFor(() => expect(result.current.fav.isSuccess).toBe(true));
  // A heart doesn't change which recipes a plain library lists, so it is not refetched.
  expect(library).toBe(1);
  result.current.fav.mutate({ id: ID, favourite: false });
  result.current.add.mutate({ collectionId: CAT, recipeId: ID });
  await waitFor(() => expect(library).toBeGreaterThanOrEqual(2));
  const sent = api.requests
    .filter((r) => r.method !== 'GET')
    .map((r) => `${r.method} ${new URL(r.url).pathname.replace(ID, ':r').replace(CAT, ':c')}`);
  expect(sent).toContain('PUT /api/recipes/:r/favourite');
  expect(sent).toContain('DELETE /api/recipes/:r/favourite');
  expect(sent).toContain('PUT /api/collections/:c/recipes/:r');
});

test('a failed favourite rolls the heart back', async () => {
  fakeApi({
    '/api/recipes': () => Response.json({ items: [{ id: ID, isFavourite: false }], nextOffset: null }),
    [`/api/recipes/${ID}/favourite`]: () => Response.json({ error: 'gone' }, { status: 404 }),
  });
  const client = qc();
  const { useRecipes } = await import('@/hooks/recipes');
  const { result } = renderHook(() => ({ list: useRecipes(), fav: useToggleFavourite() }), { wrapper: wrap(client) });
  await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
  result.current.fav.mutate({ id: ID, favourite: true });
  await waitFor(() => expect(result.current.fav.isError).toBe(true));
  expect(result.current.list.data?.pages[0]?.items[0]).toMatchObject({ isFavourite: false });
});

test('two quick label changes both land: each starts from the filing as it stands when its turn comes', async () => {
  const T2 = '44444444-4444-4444-8444-444444444444';
  let saved = { categoryId: null as string | null, tagIds: [] as string[] };
  const bodies: unknown[] = [];
  fakeApi({
    [`/api/recipes/${ID}/organisation`]: () =>
      Response.json({
        category: saved.categoryId && { id: saved.categoryId, name: 'C' },
        tags: saved.tagIds.map((id) => ({ id, name: id })),
        collections: [],
        isFavourite: false,
      }),
    [`/api/recipes/${ID}/labels`]: async (req) => {
      const body = (await req.json()) as typeof saved;
      bodies.push(body);
      await new Promise((r) => setTimeout(r, 30));
      saved = body;
      return Response.json({ category: null, tags: [], collections: [], isFavourite: false });
    },
  });
  const client = qc();
  const { result } = renderHook(() => ({ org: useRecipeOrganisation(ID), edit: useLabelEditor(ID) }), {
    wrapper: wrap(client),
  });
  await waitFor(() => expect(result.current.org.isSuccess).toBe(true));
  // Both clicks happen before the first save has returned.
  const first = result.current.edit.setTag(CAT, true);
  const second = result.current.edit.setTag(T2, true);
  await Promise.all([first, second]);
  expect(bodies).toEqual([
    { categoryId: null, tagIds: [CAT] },
    { categoryId: null, tagIds: [CAT, T2] },
  ]);
});
