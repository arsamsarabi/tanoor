// The browser's install prompt, kept until the /offline page offers it. Chrome fires `beforeinstallprompt`
// once, early, so main.tsx captures it at startup; iOS Safari never fires it (the page shows help instead).

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (e: InstallEvent | null): void => {
  deferred = e;
  for (const l of listeners) l();
};

export const getInstallPrompt = (): InstallEvent | null => deferred;
export const subscribeInstallPrompt = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const resetInstallPrompt = (): void => set(null);

/** Starts listening; the browser's own mini-banner is suppressed so the page decides when to offer. */
export function captureInstallPrompt(target: EventTarget = window): void {
  target.addEventListener('beforeinstallprompt', (e: Event): void => {
    e.preventDefault();
    set(e as InstallEvent);
  });
  target.addEventListener('appinstalled', (): void => set(null));
}

/** Shows the browser's install dialog. A prompt can be used once, so it is cleared either way. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  set(null);
  await e.prompt();
  return (await e.userChoice).outcome;
}

/** Running as an installed app: no install offer then. */
export const isStandalone = (win: Window = window): boolean =>
  win.matchMedia('(display-mode: standalone)').matches ||
  (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
