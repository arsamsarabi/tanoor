import { useRef } from 'react';

/**
 * For an alert dialog whose trigger goes away once confirmed (a revoked token, a removed passkey): Radix would
 * return focus to the vanished trigger, which drops it on the page. Spread `content` on `AlertDialogContent`,
 * call `confirm` from the action, and focus lands on `target()` instead.
 */
export function useFocusAfterConfirm(target: () => HTMLElement | null | undefined): {
  readonly confirm: () => void;
  readonly onCloseAutoFocus: (e: Event) => void;
} {
  const confirmed = useRef(false);
  return {
    confirm: (): void => {
      confirmed.current = true;
    },
    onCloseAutoFocus: (e: Event): void => {
      if (!confirmed.current) return;
      e.preventDefault();
      target()?.focus();
    },
  };
}
