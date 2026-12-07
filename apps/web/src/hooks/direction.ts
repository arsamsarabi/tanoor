import { useSyncExternalStore } from 'react';

const read = (): 'ltr' | 'rtl' => (document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr');

const subscribe = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  return (): void => observer.disconnect();
};

/** `<html dir>`, which i18n keeps in step with the language; watched, so a dir set by hand (or by a test) applies too. */
export const useDocumentDirection = (): 'ltr' | 'rtl' => useSyncExternalStore(subscribe, read);
