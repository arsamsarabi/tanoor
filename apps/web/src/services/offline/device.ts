import { cacheMedia, idbStore } from './idb';
import { createOffline, type Offline } from './offline';
import { memoryMedia, memoryStore } from './snapshot';

/** This device's snapshots. Without IndexedDB or Cache Storage (old browsers, the test DOM) they live in memory. */
export const offline: Offline = createOffline(
  typeof indexedDB === 'undefined' ? memoryStore() : idbStore(),
  typeof caches === 'undefined' ? memoryMedia() : cacheMedia(),
);
