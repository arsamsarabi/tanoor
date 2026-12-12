// Offline snapshots: what the device keeps so pinned and recently opened recipes read (and cook) without a
// network. Pure rules over a SnapshotStore and a MediaCache; the page calls it, the service worker never does.
import type { Schemas } from '@tanoor/api-client';
import { mediaIdsOf } from '@tanoor/core/recipes';
import {
  MAX_UNPINNED,
  type MediaCache,
  parseSnapshot,
  SNAPSHOT_SCHEMA_VERSION,
  type Snapshot,
  type SnapshotStore,
} from './snapshot';

const photoUrls = (recipe: Schemas['Recipe']): string[] =>
  mediaIdsOf(recipe).flatMap((id) => [`/api/media/${id}/thumb`, `/api/media/${id}/display`]);

interface SaveInput {
  readonly userId: string;
  readonly recipe: Schemas['Recipe'];
  /** Omit to keep the note the snapshot has. */
  readonly note?: string | null;
}

export interface Offline {
  /** An online open: upserts the snapshot (pinned unchanged, new ones unpinned), refreshes its photos, evicts. */
  save(input: SaveInput): Promise<void>;
  /** The snapshot, only for the user who saved it. */
  get(userId: string, recipeId: string): Promise<Snapshot | null>;
  list(userId: string): Promise<Snapshot[]>;
  setPinned(recipeId: string, pinned: boolean): Promise<void>;
  setNote(recipeId: string, note: string): Promise<void>;
  /** Deletes one snapshot and the photos nothing else uses. */
  remove(recipeId: string): Promise<void>;
  removeAll(): Promise<void>;
  /** A session was seen online: another user than the device's wipes it first. */
  noteSession(userId: string): Promise<void>;
  /** The server answered "no session" online: data held for a user on this device is wiped. */
  noteSignedOut(): Promise<void>;
  /** Who the device's data belongs to, for reading while the session can't be checked. */
  deviceUserId(): Promise<string | null>;
  /** Everything: database, photos. Sign-out and an account switch. */
  wipe(): Promise<void>;
}

export function createOffline(store: SnapshotStore, media: MediaCache, now: () => number = Date.now): Offline {
  const read = async (id: string): Promise<Snapshot | null> => {
    const raw = await store.get(id);
    if (raw === undefined) return null;
    const s = parseSnapshot(raw);
    if (!s) await store.delete(id); // unknown or older version: gone, the next online open rewrites it
    return s;
  };
  const readAll = async (): Promise<Snapshot[]> => {
    const out: Snapshot[] = [];
    for (const raw of await store.all()) {
      const s = parseSnapshot(raw);
      if (s) out.push(s);
      else if (raw && typeof raw === 'object') await store.delete(String((raw as { recipeId?: unknown }).recipeId));
    }
    return out;
  };
  /** Drops photos no remaining snapshot lists. */
  const prune = async (candidates: readonly string[]): Promise<void> => {
    if (candidates.length === 0) return;
    const used = new Set((await readAll()).flatMap((s) => s.mediaUrls));
    await Promise.all(candidates.filter((u) => !used.has(u)).map((u) => media.delete(u)));
  };
  const remove = async (id: string): Promise<void> => {
    const s = await read(id);
    await store.delete(id);
    if (s) await prune(s.mediaUrls);
  };
  const evict = async (): Promise<void> => {
    const unpinned = (await readAll()).filter((s) => !s.pinned).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    for (const s of unpinned.slice(MAX_UNPINNED)) await remove(s.recipeId);
  };
  const wipe = async (): Promise<void> => {
    await Promise.all([store.wipe(), media.wipe()]);
  };

  return {
    async save({ userId, recipe, note }: SaveInput): Promise<void> {
      const before = await read(recipe.id);
      const mediaUrls = photoUrls(recipe);
      // Photos first: a snapshot never lists a photo that was not even tried. A failed photo is not fatal.
      await Promise.allSettled(mediaUrls.map(async (u) => ((await media.has(u)) ? undefined : media.add(u))));
      const t = now();
      await store.put({
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
        userId,
        recipeId: recipe.id,
        pinned: before?.userId === userId ? before.pinned : false,
        lastOpenedAt: t,
        savedAt: t,
        recipe,
        note: note !== undefined ? note : before?.userId === userId ? before.note : null,
        mediaUrls,
      });
      if (before) await prune(before.mediaUrls.filter((u) => !mediaUrls.includes(u)));
      await evict();
    },
    async get(userId: string, id: string): Promise<Snapshot | null> {
      const s = await read(id);
      return s && s.userId === userId ? s : null;
    },
    async list(userId: string): Promise<Snapshot[]> {
      return (await readAll()).filter((s) => s.userId === userId).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    },
    async setPinned(id: string, pinned: boolean): Promise<void> {
      const s = await read(id);
      if (!s) return;
      await store.put({ ...s, pinned });
      if (!pinned) await evict();
    },
    async setNote(id: string, note: string): Promise<void> {
      const s = await read(id);
      if (s) await store.put({ ...s, note });
    },
    remove,
    async removeAll(): Promise<void> {
      const urls = (await readAll()).flatMap((s) => s.mediaUrls);
      for (const s of await readAll()) await store.delete(s.recipeId);
      await prune(urls);
    },
    async noteSession(userId: string): Promise<void> {
      const known = await store.getUserId();
      if (known !== null && known !== userId) await wipe();
      if (known !== userId) await store.setUserId(userId);
    },
    async noteSignedOut(): Promise<void> {
      if ((await store.getUserId()) !== null) await wipe();
    },
    deviceUserId: (): Promise<string | null> => store.getUserId(),
    wipe,
  };
}
