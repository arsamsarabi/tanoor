/** A failed `fetch` (no network): a TypeError, unlike an ApiError, which is the server answering. */
export const isNetworkFailure = (e: unknown): boolean => e instanceof TypeError;

const statusOf = (e: unknown): number | null =>
  typeof (e as { status?: unknown } | null)?.status === 'number' ? (e as { status: number }).status : null;

/**
 * Reads from the network, with the device's snapshot as the fallback for a network failure only. An answer from
 * the server is never replaced by a snapshot: 403 or 404 means access was lost or the recipe is gone, so
 * `revoked` runs (it deletes the snapshot) and the error stands. A failing `saved` hook never fails the read.
 */
export async function readThrough<T>({
  online,
  snapshot,
  saved,
  revoked,
}: {
  readonly online: () => Promise<T>;
  readonly snapshot: () => Promise<T | null>;
  readonly saved?: (value: T) => Promise<void>;
  readonly revoked?: () => Promise<void>;
}): Promise<T> {
  try {
    const value = await online();
    await saved?.(value).catch((e: unknown) => console.error('offline save', e));
    return value;
  } catch (e) {
    if (isNetworkFailure(e)) {
      const kept = await snapshot().catch((): null => null);
      if (kept !== null) return kept;
    } else if (statusOf(e) === 403 || statusOf(e) === 404) {
      await revoked?.().catch((err: unknown) => console.error('offline revoke', err));
    }
    throw e;
  }
}
