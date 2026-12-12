import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { fakeApi } from '@/testing';
import { useExplore } from './explore';

function wrapper({ children }: { children: ReactNode }): ReactNode {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

test('explore sends the sort and filters, and answers a page', async () => {
  const api = fakeApi({ '/api/explore': () => Response.json({ items: [{ id: 'a' }], nextOffset: null }) });
  const { result } = renderHook(() => useExplore({ sort: 'favourited', diet: ['VeganDiet'] }), { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.pages[0]?.items.map((r) => r.id)).toEqual(['a']);
  const query = new URL(api.requests[0]?.url ?? '').searchParams;
  expect(query.get('sort')).toBe('favourited');
  expect(query.getAll('diet')).toEqual(['VeganDiet']);
});

test('401 and 429 reach the caller with their status', async () => {
  for (const status of [401, 429]) {
    fakeApi({ '/api/explore': () => Response.json({ error: 'no' }, { status }) });
    const { result } = renderHook(() => useExplore(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status });
  }
});
