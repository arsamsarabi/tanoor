// Sonner loads in its own chunk, with the lazy <Toaster> in the root, to keep it out of the first bundle.
// Toasts follow a cook's action, by when the root has long since loaded the chunk and mounted the Toaster.

/** Confirms a finished action in a toast. For confirmations only: errors that need action stay inline. */
export function toastSuccess(message: string): void {
  void import('sonner').then(({ toast }) => toast.success(message));
}
