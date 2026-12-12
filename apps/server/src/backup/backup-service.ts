// Builds the instance backup: manifest first, then one JSON file per table, then every stored photo file.
// The tables come from one consistent snapshot. The archive holds password hashes and private recipes, so
// the route only ever returns it to the admin.

import type { Readable } from 'node:stream';
import { gzipStream, sha256Hex, type TarFile, tarChunks } from '@tanoor/core/archive';
import { log } from '@tanoor/core/log';
import { type Db, repo } from '@tanoor/db';
import type { MediaStorage } from '@tanoor/media';
import { version } from '@/http/openapi';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, type BackupManifest } from './tables';

export interface BackupDeps {
  db: Db;
  storage: MediaStorage;
}

const enc = new TextEncoder();

export async function createBackup(
  { db, storage }: BackupDeps,
  now: Date = new Date(),
): Promise<{ filename: string; body: Readable }> {
  const { rows, migrations } = await repo.dumpTables(db);
  const data = Object.fromEntries(repo.BACKUP_TABLES.map((t) => [t, enc.encode(JSON.stringify(rows[t]))])) as Record<
    repo.BackupTable,
    Uint8Array
  >;

  // Hash every file first (the manifest comes first in the archive), then read them again to stream.
  const media: BackupManifest['media'] = [];
  for (const key of new Set(rows.media_variants.map((v) => String(v.storageKey)))) {
    const file = await storage.get(key);
    if (!file) {
      log.error('backup failed: a photo file is missing from storage', { key });
      throw new Error(`photo file ${key} is missing from storage; the backup would not restore`);
    }
    media.push({ key, bytes: file.length, sha256: sha256Hex(file) });
  }

  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt: now.toISOString(),
    appVersion: version,
    schemaMigrations: migrations,
    tables: Object.fromEntries(
      repo.BACKUP_TABLES.map((t) => [t, { rows: rows[t].length, sha256: sha256Hex(data[t]) }]),
    ) as BackupManifest['tables'],
    media,
  };
  const manifestBytes = enc.encode(JSON.stringify(manifest, null, 2));

  async function* files(): AsyncGenerator<TarFile> {
    yield { name: 'manifest.json', size: manifestBytes.length, body: manifestBytes };
    for (const t of repo.BACKUP_TABLES) yield { name: `data/${t}.json`, size: data[t].length, body: data[t] };
    for (const m of media) {
      const file = await storage.get(m.key);
      if (!file || sha256Hex(file) !== m.sha256) throw new Error(`media file ${m.key} changed during the backup`);
      yield { name: `media/${m.key}`, size: file.length, body: file };
    }
  }

  const body = gzipStream(tarChunks(files()));
  body.on('error', (err) => log.error('backup stream failed', { error: err.message }));
  log.info('backup created', {
    rows: Object.fromEntries(repo.BACKUP_TABLES.map((t) => [t, rows[t].length])),
    mediaFiles: media.length,
  });
  return { filename: `tanoor-backup-${now.toISOString().slice(0, 10)}.tar.gz`, body };
}
