import { beforeEach, expect, test } from 'bun:test';
import { captureInstallPrompt, getInstallPrompt, isStandalone, promptInstall, resetInstallPrompt } from './install';

function fakeEvent(
  outcome: 'accepted' | 'dismissed',
): Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  e.prompt = async (): Promise<void> => undefined;
  e.userChoice = Promise.resolve({ outcome });
  return e;
}

beforeEach(() => resetInstallPrompt());

test('the deferred prompt is kept, the browser banner is suppressed, and use clears it', async () => {
  const target = new EventTarget();
  captureInstallPrompt(target);
  const e = fakeEvent('accepted');
  target.dispatchEvent(e);
  expect(e.defaultPrevented).toBe(true);
  expect(getInstallPrompt()).not.toBeNull();
  expect(await promptInstall()).toBe('accepted');
  expect(getInstallPrompt()).toBeNull();
  expect(await promptInstall()).toBe('unavailable');
});

test('appinstalled clears the prompt', () => {
  const target = new EventTarget();
  captureInstallPrompt(target);
  target.dispatchEvent(fakeEvent('dismissed'));
  target.dispatchEvent(new Event('appinstalled'));
  expect(getInstallPrompt()).toBeNull();
});

test('isStandalone reads display-mode and iOS standalone', () => {
  expect(isStandalone({ matchMedia: () => ({ matches: true }) } as unknown as Window)).toBe(true);
  expect(
    isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } } as unknown as Window),
  ).toBe(true);
  expect(isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} } as unknown as Window)).toBe(false);
});
