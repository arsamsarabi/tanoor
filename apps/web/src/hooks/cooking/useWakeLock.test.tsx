import { afterEach, expect, test } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';
import { useWakeLock } from './useWakeLock';

interface Fake {
  requests: number;
  released: number;
}
function install(reject = false): Fake {
  const fake: Fake = { requests: 0, released: 0 };
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async (): Promise<unknown> => {
        fake.requests += 1;
        if (reject) throw new DOMException('no', 'NotAllowedError');
        return {
          release: async (): Promise<void> => {
            fake.released += 1;
          },
        };
      },
    },
  });
  return fake;
}
afterEach(() => Reflect.deleteProperty(navigator, 'wakeLock'));

test('asks for the screen lock, asks again when the tab returns, and lets go on unmount', async () => {
  const fake = install();
  const { result, unmount } = renderHook(() => useWakeLock());
  await waitFor(() => expect(result.current).toBe('active'));
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(fake.requests).toBe(2));
  unmount();
  await waitFor(() => expect(fake.released).toBeGreaterThan(0));
});

test('where the lock is missing or refused the status says so and nothing throws', async () => {
  const { result } = renderHook(() => useWakeLock());
  await waitFor(() => expect(result.current).toBe('unavailable'));
  install(true);
  const refused = renderHook(() => useWakeLock());
  await waitFor(() => expect(refused.result.current).toBe('unavailable'));
});
