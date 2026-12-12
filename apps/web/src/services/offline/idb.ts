// The browser-backed SnapshotStore (IndexedDB) and MediaCache (Cache Storage). Thin on purpose: the rules live
// in offline.ts and are tested there; these two are exercised by the Playwright offline spec.
import type { MediaCache, Snapshot, SnapshotStore } from './snapshot';

export const DB_NAME = 'tanoor-offline';
export const MEDIA_CACHE = 'tanoor-media-v1';
const SNAPSHOTS = 'snapshots';
const META = 'meta';

const done = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = (): void => resolve(req.result);
    req.onerror = (): void => reject(req.error);
  });

export function idbStore(): SnapshotStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (): void => {
        req.result.createObjectStore(SNAPSHOTS, { keyPath: 'recipeId' });
        req.result.createObjectStore(META);
      };
      req.onsuccess = (): void => {
        // Another tab deleting the database (sign-out) must not be blocked by this connection.
        req.result.onversionchange = (): void => {
          req.result.close();
          opened = null;
        };
        resolve(req.result);
      };
      req.onerror = (): void => {
        opened = null;
        reject(req.error);
      };
    });
    return opened;
  };
  const store = async (name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> =>
    (await open()).transaction(name, mode).objectStore(name);
  return {
    all: async (): Promise<unknown[]> => done((await store(SNAPSHOTS, 'readonly')).getAll()),
    get: async (id: string): Promise<unknown> => done((await store(SNAPSHOTS, 'readonly')).get(id)),
    put: async (s: Snapshot): Promise<void> => void (await done((await store(SNAPSHOTS, 'readwrite')).put(s))),
    delete: async (id: string): Promise<void> => void (await done((await store(SNAPSHOTS, 'readwrite')).delete(id))),
    getUserId: async (): Promise<string | null> => {
      const v = (await done((await store(META, 'readonly')).get('session'))) as { userId?: unknown } | undefined;
      return typeof v?.userId === 'string' ? v.userId : null;
    },
    setUserId: async (userId: string): Promise<void> =>
      void (await done((await store(META, 'readwrite')).put({ userId }, 'session'))),
    wipe: async (): Promise<void> => {
      if (opened) (await opened).close();
      opened = null;
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = (): void => resolve();
        req.onerror = (): void => reject(req.error);
        req.onblocked = (): void => resolve(); // another tab closes its connection on versionchange
      });
    },
  };
}

export function cacheMedia(): MediaCache {
  return {
    has: async (url: string): Promise<boolean> => (await (await caches.open(MEDIA_CACHE)).match(url)) !== undefined,
    add: async (url: string): Promise<void> => {
      const res = await fetch(url, { credentials: 'include' });
      // Only a real photo: never an error page or a redirect to sign-in.
      if (res.status !== 200 || !res.headers.get('content-type')?.startsWith('image/webp')) return;
      await (await caches.open(MEDIA_CACHE)).put(url, res);
    },
    delete: async (url: string): Promise<void> => void (await (await caches.open(MEDIA_CACHE)).delete(url)),
    wipe: async (): Promise<void> => void (await caches.delete(MEDIA_CACHE)),
  };
}
