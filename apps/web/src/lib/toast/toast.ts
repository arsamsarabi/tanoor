// Sonner loads in its own chunk, with the lazy <Toaster> in the root, to keep it out of the first bundle.
// shortcut: a toast fired before the lazy Toaster mounts is dropped (sonner doesn't queue); mount it eagerly if that's ever seen.

/** Confirms a finished action in a toast. For confirmations only: errors that need action stay inline. */
export function toastSuccess(message: string): void {
  void import('sonner').then(({ toast }) => toast.success(message));
}
