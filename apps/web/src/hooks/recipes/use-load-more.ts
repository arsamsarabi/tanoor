import type { InfiniteQueryObserverResult } from '@tanstack/react-query';
import { type RefObject, useCallback, useEffect, useRef } from 'react';

/**
 * "Load more" for a list of links: fetches the next page, then moves focus to the first new link, so a keyboard
 * or screen-reader user lands where the new recipes start instead of back at the top. `count` is how many are shown.
 */
export function useLoadMore(
  list: RefObject<HTMLElement | null>,
  count: number,
  fetchNextPage: () => Promise<InfiniteQueryObserverResult>,
): () => Promise<void> {
  const from = useRef<number | null>(null);
  useEffect(() => {
    if (from.current === null || count <= from.current) return;
    list.current?.querySelectorAll<HTMLElement>('li a')[from.current]?.focus();
    from.current = null;
  }, [count, list]);
  return useCallback(async (): Promise<void> => {
    from.current = count;
    // A failed fetch must not leave the focus move armed: it would fire on some later, unrelated growth.
    const result = await fetchNextPage().catch((): null => null);
    if (!result || result.isError) from.current = null;
  }, [count, fetchNextPage]);
}
