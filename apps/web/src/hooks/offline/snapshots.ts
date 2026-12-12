// The I/O boundary between server state and the device's snapshots: who the snapshot is for, and the save that
// follows an online open. The rules (cap, pins, versions) are in services/offline.
import type { QueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import type { Recipe } from '@/hooks/recipes';
import { sessionQuery } from '@/hooks/session';
import { offline } from '@/services';

/** The signed-in user per the cached session; null for a visitor or while the session is unknown. */
export const sessionUserId = (qc: QueryClient): string | null =>
  qc.getQueryData(sessionQuery.queryKey)?.user.id ?? null;

/** Whose snapshots may be read: the live session's user, or, when it can't be checked, the device's last one. */
export async function readerId(qc: QueryClient): Promise<string> {
  return sessionUserId(qc) ?? (await offline.deviceUserId()) ?? '';
}

/** After an online open: keep the recipe (and the cook's note) on the device. A visitor keeps nothing. */
export async function keepOffline(qc: QueryClient, recipe: Recipe): Promise<void> {
  // Usually cached already (the root guard reads it); a direct hit may beat it, so ask.
  const userId = (await qc.fetchQuery(sessionQuery).catch((): null => null))?.user.id;
  if (!userId) return;
  // Best effort: a missing note leaves whatever the snapshot already has.
  const note = await api
    .GET('/recipes/{id}/cooking-note', { params: { path: { id: recipe.id } } })
    .then((res) => (res.response.ok ? (res.data?.text ?? '') : undefined))
    .catch((): undefined => undefined);
  await offline.save({ userId, recipe, note });
  await qc.invalidateQueries({ queryKey: ['offline'] });
}
