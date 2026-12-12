// Restoring a backup: the one API call that sends a raw file, so it uses fetch directly (the typed
// client sends JSON). The server validates the whole archive before it changes anything.
export const RESTORE_WORD = 'RESTORE';

/** The confirmation button turns on only with a file chosen and the word typed exactly. */
export const canRestore = (file: File | null, typed: string): boolean => file !== null && typed === RESTORE_WORD;

/** The server's message for a refused restore, which names what is wrong with the file. */
export class RestoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'RestoreError';
  }
}

export interface RestoreResult {
  readonly restored: Readonly<Record<string, number>>;
  readonly signedOut: true;
}

export async function restoreBackup(file: File): Promise<RestoreResult> {
  const res = await fetch('/api/admin/restore', {
    method: 'POST',
    headers: { 'content-type': 'application/gzip' },
    body: file,
    credentials: 'same-origin',
  });
  if (!res.ok) {
    const body = (await res.json().catch((): null => null)) as { error?: unknown } | null;
    throw new RestoreError(typeof body?.error === 'string' ? body.error : '', res.status);
  }
  return (await res.json()) as RestoreResult;
}
