import { afterEach, expect, test } from 'bun:test';
import type { InfiniteQueryObserverResult } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { useLoadMore } from './use-load-more';

afterEach(() => {
  for (const ul of document.querySelectorAll('body > ul')) ul.remove();
});

const list = (): { current: HTMLElement } => {
  const ul = document.createElement('ul');
  ul.innerHTML = '<li><a href="#a">a</a></li><li><a href="#b">b</a></li>';
  document.body.append(ul);
  return { current: ul };
};

test('focus moves to the first new link after a page loads', async () => {
  const ref = list();
  const { result, rerender } = renderHook(
    ({ count }) => useLoadMore(ref, count, async () => ({ isError: false }) as InfiniteQueryObserverResult),
    {
      initialProps: { count: 1 },
    },
  );
  await act(async () => result.current());
  rerender({ count: 2 });
  expect(document.activeElement?.textContent).toBe('b');
});

test('a failed load does not steal focus when the list grows later', async () => {
  const ref = list();
  (document.activeElement as HTMLElement | null)?.blur();
  const { result, rerender } = renderHook(
    ({ count }) => useLoadMore(ref, count, async () => ({ isError: true }) as InfiniteQueryObserverResult),
    {
      initialProps: { count: 1 },
    },
  );
  await act(async () => result.current());
  rerender({ count: 2 });
  expect(document.activeElement?.textContent).not.toBe('b');
});
