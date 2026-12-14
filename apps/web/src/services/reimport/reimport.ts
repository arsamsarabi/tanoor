// Importing an export sends the file itself, so it uses fetch (the typed client sends JSON).
import type { Schemas } from '@tanoor/api-client';

export type ImportResult = Schemas['ImportResult'];

/** The server's message for a refused import, which names what is wrong with the file. */
export class ImportError extends Error {}

export async function importExport(file: File, updateChanged: boolean): Promise<ImportResult> {
  const res = await fetch(`/api/me/import?updateChanged=${updateChanged}`, {
    method: 'POST',
    headers: { 'content-type': 'application/gzip' },
    body: file,
    credentials: 'same-origin',
  });
  if (!res.ok) {
    const body = (await res.json().catch((): null => null)) as { error?: unknown } | null;
    throw new ImportError(typeof body?.error === 'string' ? body.error : '');
  }
  return (await res.json()) as ImportResult;
}
