import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useSignOut } from '@/hooks/auth';
import { useCookingNote } from '@/hooks/cooking';
import { useCreateRecipe, useRecipe } from '@/hooks/recipes';
import { sessionQuery } from '@/hooks/session';
import { createQueryClient } from '@/lib/query-client';
import { offline } from '@/services';
import { fakeApi, jsonError } from '@/testing';

const recipe = {
  id: 'r1',
  name: 'Soup',
  image: null,
  gallery: [],
  recipeInstructions: [],
} as unknown as Schemas['Recipe'];
const offlineFetch = (): Response => {
  throw new TypeError('Failed to fetch');
};
const client = createQueryClient();
client.setDefaultOptions({ ...client.getDefaultOptions(), queries: { networkMode: 'always', retry: false } });
const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(async () => {
  client.clear();
  await offline.wipe();
  await offline.noteSession('u1');
});
afterEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

test('a network failure reads the recipe from the snapshot', async () => {
  await offline.save({ userId: 'u1', recipe, note: 'no salt' });
  fakeApi({ '/api/recipes/r1': offlineFetch });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.data?.name).toBe('Soup'));
});

test('without a snapshot the failure shows as an error', async () => {
  fakeApi({ '/api/recipes/r1': offlineFetch });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
});

test('another user never reads the snapshot', async () => {
  await offline.save({ userId: 'someone-else', recipe });
  fakeApi({ '/api/recipes/r1': offlineFetch });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
});

test('a 404 does not fall back and deletes the snapshot', async () => {
  await offline.save({ userId: 'u1', recipe });
  fakeApi({ '/api/recipes/r1': () => jsonError(404, 'gone') });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(await offline.get('u1', 'r1')).toBeNull();
});

test('an online open of a signed-in user saves a snapshot with the note', async () => {
  client.setQueryData(['session'], { user: { id: 'u1' }, session: {} });
  fakeApi({
    '/api/recipes/r1': () => Response.json(recipe),
    '/api/recipes/r1/cooking-note': () => Response.json({ text: 'less salt', dateModified: null }),
  });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.data).toBeDefined());
  await waitFor(async () => expect((await offline.get('u1', 'r1'))?.note).toBe('less salt'));
});

test('a visitor saves nothing', async () => {
  client.setQueryData(['session'], null);
  fakeApi({ '/api/recipes/r1': () => Response.json(recipe) });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(await offline.list('u1')).toEqual([]);
});

test('the note reads from the snapshot when the network fails', async () => {
  await offline.save({ userId: 'u1', recipe, note: 'no salt' });
  fakeApi({ '/api/recipes/r1/cooking-note': offlineFetch });
  const { result } = renderHook(() => useCookingNote('r1', true), { wrapper });
  await waitFor(() => expect(result.current.data?.text).toBe('no salt'));
});

test('sign-out wipes the device before the request is sent', async () => {
  await offline.save({ userId: 'u1', recipe });
  let seenAtRequest = -1;
  fakeApi({
    '/api/auth/sign-out': async () => {
      seenAtRequest = (await offline.list('u1')).length;
      return Response.json({ success: true });
    },
  });
  const { result } = renderHook(() => useSignOut(), { wrapper });
  result.current.mutate();
  await waitFor(() => expect(seenAtRequest).toBe(0));
  expect(await offline.deviceUserId()).toBeNull();
});

test('a mutation while offline runs and fails; it is never paused to run later', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  fakeApi({ '/api/recipes': offlineFetch });
  const { result } = renderHook(() => useCreateRecipe(), { wrapper });
  result.current.mutate({} as never);
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.isPaused).toBe(false);
});

test('sign-out still signs out when wiping the device fails; a failed request surfaces as an error', async () => {
  const wipe = offline.wipe;
  offline.wipe = async (): Promise<void> => {
    throw new Error('idb broken');
  };
  try {
    let called = 0;
    fakeApi({
      '/api/auth/sign-out': () => {
        called++;
        return jsonError(500, 'down');
      },
    });
    const { result } = renderHook(() => useSignOut(), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(called).toBe(1);
  } finally {
    offline.wipe = wipe;
  }
});

test('an online session of null wipes the device; a 401 on a recipe read does too', async () => {
  await offline.save({ userId: 'u1', recipe });
  fakeApi({ '/api/auth/get-session': () => Response.json(null) });
  await client.fetchQuery({ ...sessionQuery, staleTime: 0 });
  expect(await offline.deviceUserId()).toBeNull();

  await offline.noteSession('u1');
  await offline.save({ userId: 'u1', recipe });
  fakeApi({ '/api/recipes/r1': () => jsonError(401, 'no') });
  const { result } = renderHook(() => useRecipe('r1'), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(await offline.list('u1')).toEqual([]);
});

test('the recipe resolves before its snapshot has finished saving', async () => {
  client.setQueryData(['session'], { user: { id: 'u1' }, session: {} });
  const add = offline.save;
  let release: () => void = () => undefined;
  offline.save = (async (input: Parameters<typeof add>[0]): Promise<void> => {
    await new Promise<void>((r) => {
      release = r;
    });
    return add(input);
  }) as typeof add;
  try {
    fakeApi({
      '/api/recipes/r1': () => Response.json(recipe),
      '/api/recipes/r1/cooking-note': () => Response.json({ text: '', dateModified: null }),
    });
    const { result } = renderHook(() => useRecipe('r1'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    release();
  } finally {
    offline.save = add;
  }
});
