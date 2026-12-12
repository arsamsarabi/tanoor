import { QueryClient } from '@tanstack/react-query';
import { isNetworkFailure } from '@/services';

/**
 * The app's QueryClient. `networkMode: 'always'` runs queries and mutations even while the browser says it is
 * offline: queries must reach their snapshot fallback, and a paused mutation would silently run later, which
 * breaks "edits need a connection". A failed fetch is not retried (retrying would only delay the fallback).
 */
export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: 'always',
        retry: (count: number, e: unknown): boolean => !isNetworkFailure(e) && count < 3,
      },
      mutations: { networkMode: 'always' },
    },
  });
