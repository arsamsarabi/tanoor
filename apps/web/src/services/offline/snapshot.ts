// What is kept on the device for one recipe, and the two places it lives. The interfaces keep the logic
// (offline.ts) free of IndexedDB and Cache Storage, so it is tested with the in-memory versions.
import type { Schemas } from '@tanoor/api-client';

/** The snapshot schema. Bump it when the shape changes: an older snapshot is dropped, never migrated (it is a cache). */
export const SNAPSHOT_SCHEMA_VERSION = 1;
/** Unpinned snapshots kept; the oldest opened go first. Pinned ones are never evicted. */
export const MAX_UNPINNED = 10;

export interface Snapshot {
  readonly schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  /** The session user at save time: a snapshot is only ever shown to them. */
  readonly userId: string;
  readonly recipeId: string;
  readonly pinned: boolean;
  readonly lastOpenedAt: number;
  readonly savedAt: number;
  /** The API's Recipe as served. */
  readonly recipe: Schemas['Recipe'];
  /** The cook's private note (never part of the recipe document). */
  readonly note: string | null;
  /** The photo URLs held in the media cache for this snapshot. */
  readonly mediaUrls: readonly string[];
}

/** The snapshot if `raw` is a current-version one; null for anything else (the caller deletes it). */
export function parseSnapshot(raw: unknown): Snapshot | null {
  const s = raw as Partial<Snapshot> | null;
  if (!s || typeof s !== 'object' || s.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) return null;
  const ok =
    typeof s.userId === 'string' &&
    typeof s.recipeId === 'string' &&
    typeof s.pinned === 'boolean' &&
    typeof s.lastOpenedAt === 'number' &&
    typeof s.savedAt === 'number' &&
    (s.note === null || typeof s.note === 'string') &&
    Array.isArray(s.mediaUrls) &&
    s.mediaUrls.every((u) => typeof u === 'string') &&
    typeof s.recipe === 'object' &&
    s.recipe !== null &&
    (s.recipe as { id?: unknown }).id === s.recipeId;
  if (!ok) return null;
  const saved = s as Snapshot;
  // Copies saved before imports existed lack these fields; read them as never imported.
  const recipe = Object.assign({ isBasedOnUrl: null, unverifiedFields: [], unparsedIngredientIds: [] }, saved.recipe);
  return { ...saved, recipe };
}

export interface SnapshotStore {
  all(): Promise<unknown[]>;
  get(recipeId: string): Promise<unknown>;
  put(snapshot: Snapshot): Promise<void>;
  delete(recipeId: string): Promise<void>;
  /** The user whose data is on this device (written when a session is seen online). */
  getUserId(): Promise<string | null>;
  setUserId(userId: string): Promise<void>;
  /** Deletes the whole database. */
  wipe(): Promise<void>;
}

export interface MediaCache {
  has(url: string): Promise<boolean>;
  /** Fetches the photo and keeps it; resolves quietly when it can't (the recipe still works without it). */
  add(url: string): Promise<void>;
  delete(url: string): Promise<void>;
  wipe(): Promise<void>;
}

export function memoryStore(): SnapshotStore {
  let rows = new Map<string, unknown>();
  let userId: string | null = null;
  return {
    all: async (): Promise<unknown[]> => [...rows.values()],
    get: async (id: string): Promise<unknown> => rows.get(id),
    put: async (s: Snapshot): Promise<void> => void rows.set(s.recipeId, structuredClone(s)),
    delete: async (id: string): Promise<void> => void rows.delete(id),
    getUserId: async (): Promise<string | null> => userId,
    setUserId: async (id: string): Promise<void> => {
      userId = id;
    },
    wipe: async (): Promise<void> => {
      rows = new Map();
      userId = null;
    },
  };
}

export function memoryMedia(): MediaCache & { readonly urls: Set<string> } {
  const urls = new Set<string>();
  return {
    urls,
    has: async (u: string): Promise<boolean> => urls.has(u),
    add: async (u: string): Promise<void> => void urls.add(u),
    delete: async (u: string): Promise<void> => void urls.delete(u),
    wipe: async (): Promise<void> => urls.clear(),
  };
}
