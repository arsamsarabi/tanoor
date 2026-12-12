import { useSyncExternalStore } from 'react';
import { getInstallPrompt, isStandalone, promptInstall, subscribeInstallPrompt } from '@/services';

/** Install state for the /offline page: `canInstall` while the browser has offered a prompt. */
export function useInstall(): {
  canInstall: boolean;
  installed: boolean;
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
} {
  const canInstall = useSyncExternalStore(subscribeInstallPrompt, () => getInstallPrompt() !== null);
  return { canInstall, installed: isStandalone(), install: promptInstall };
}
