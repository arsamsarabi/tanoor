// Restores a backup archive, all or nothing. Order matters: (1) the upload goes to a temp file, (2) the
// whole archive is validated (format, version, checksums, every row, relations, an admin exists) without
// touching anything, (3) the photo files are written (additive and idempotent), (4) one transaction
// replaces every table. A failure at any step leaves the database as it was; photo files written before a
// failure are extra files the daily sweep never reads and are harmless.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { collect, digest, gunzip, openArchive, sha256Hex } from '@tanoor/core/archive';
import { ConflictError, ValidationError } from '@tanoor/core/errors';
import { log } from '@tanoor/core/log';
import { type Db, repo } from '@tanoor/db';
import { assertKey, type MediaStorage } from '@tanoor/media';
import { z } from 'zod';
import { checkRelations } from './relations';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, BackupManifest, ROW_SCHEMAS } from './tables';

export const MAX_RESTORE_BYTES = 4 * 1024 ** 3;
const MAX_EXPANDED_BYTES = 32 * 1024 ** 3;
const MAX_TABLE_BYTES = 512 * 1024 ** 2;
const MAX_FILE_BYTES = 256 * 1024 ** 2;

export interface RestoreDeps {
  db: Db;
  storage: MediaStorage;
  /** Upload cap; tests lower it. */
  maxBytes?: number;
}

export interface RestoreResult {
  restored: Record<repo.BackupTable, number>;
  signedOut: true;
}

const Probe = z.looseObject({ format: z.unknown(), formatVersion: z.unknown(), schemaMigrations: z.unknown() });

const first = (what: string, err: z.ZodError): ValidationError => {
  const issue = err.issues[0];
  return new ValidationError(`${what}: ${issue ? `${issue.path.join('.')} ${issue.message}` : 'invalid'}`.trim());
};

const tooLarge = (max: number): ValidationError =>
  new ValidationError(
    `That backup is over ${Math.max(1, Math.round(max / 1024 ** 2))} MB, which this server will not accept.`,
  );

async function saveUpload(body: ReadableStream<Uint8Array>, path: string, max: number): Promise<void> {
  let total = 0;
  await pipeline(
    Readable.fromWeb(body as import('node:stream/web').ReadableStream<Uint8Array>),
    async function* (src: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
      for await (const chunk of src) {
        total += chunk.length;
        if (total > max) throw tooLarge(max);
        yield chunk;
      }
    },
    createWriteStream(path),
  );
}

const archiveOf = (path: string): ReturnType<typeof openArchive> =>
  openArchive(gunzip(createReadStream(path)), { maxBytes: MAX_EXPANDED_BYTES });

interface Checked {
  rows: repo.BackupRows;
  mediaKeys: string[];
}

/** Reads the whole archive once and throws on the first thing wrong with it. Changes nothing. */
async function validate(path: string, migrations: number): Promise<Checked> {
  const { manifest: raw, entries } = await archiveOf(path);
  const probe = Probe.safeParse(raw);
  if (!probe.success || probe.data.format !== BACKUP_FORMAT) throw new ValidationError('This is not a Tanoor backup.');
  if (probe.data.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new ValidationError(
      `This backup uses format version ${String(probe.data.formatVersion)}; this Tanoor reads version ${BACKUP_FORMAT_VERSION}.`,
    );
  }
  if (probe.data.schemaMigrations !== migrations) {
    throw new ConflictError(
      `This backup was made with ${String(probe.data.schemaMigrations)} database migrations and this Tanoor has ${migrations}. Restore it into the Tanoor version that made it.`,
    );
  }
  const parsed = BackupManifest.safeParse(raw);
  if (!parsed.success) throw first('The backup manifest is invalid', parsed.error);
  const manifest = parsed.data;

  const expected = new Map<string, { sha256: string; bytes?: number; table?: repo.BackupTable }>();
  for (const t of repo.BACKUP_TABLES) expected.set(`data/${t}.json`, { sha256: manifest.tables[t].sha256, table: t });
  for (const m of manifest.media) {
    try {
      assertKey(m.key);
    } catch {
      throw new ValidationError(`The backup lists an unsafe media key: ${JSON.stringify(m.key)}.`);
    }
    if (expected.has(`media/${m.key}`)) throw new ValidationError(`The backup lists ${m.key} twice.`);
    expected.set(`media/${m.key}`, { sha256: m.sha256, bytes: m.bytes });
  }

  const rows = {} as repo.BackupRows;
  const seen = new Set<string>();
  for await (const entry of entries) {
    const want = expected.get(entry.name);
    if (!want) throw new ValidationError(`The backup holds an unlisted file: ${entry.name}.`);
    seen.add(entry.name);
    // The declared size is checked before any byte is read or hashed.
    if (want.table ? entry.size > MAX_TABLE_BYTES : entry.size !== want.bytes) {
      throw new ValidationError(`${entry.name} does not match its declared size.`);
    }
    if (want.table) {
      const bytes = await collect(entry.body, MAX_TABLE_BYTES);
      if (sha256Hex(bytes) !== want.sha256) throw new ValidationError(`${entry.name} does not match its checksum.`);
      let list: unknown;
      try {
        list = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        throw new ValidationError(`${entry.name} is not valid JSON.`);
      }
      if (!Array.isArray(list)) throw new ValidationError(`${entry.name} is not a list of rows.`);
      if (list.length !== manifest.tables[want.table].rows) {
        throw new ValidationError(
          `${entry.name} has ${list.length} rows, the manifest says ${manifest.tables[want.table].rows}.`,
        );
      }
      const schema = ROW_SCHEMAS[want.table];
      rows[want.table] = list.map((row, i) => {
        const r = schema.safeParse(row);
        if (!r.success) throw first(`${want.table} row ${i + 1} is invalid`, r.error);
        return r.data;
      });
    } else {
      const got = await digest(entry.body);
      if (got.bytes !== want.bytes || got.sha256 !== want.sha256) {
        throw new ValidationError(`${entry.name} does not match its checksum.`);
      }
    }
  }
  for (const name of expected.keys()) if (!seen.has(name)) throw new ValidationError(`The backup is missing ${name}.`);

  const mediaKeys = manifest.media.map((m) => m.key);
  checkRelations(rows, mediaKeys);
  const have = new Set(mediaKeys);
  for (const v of rows.media_variants) {
    if (!have.has(String(v.storageKey)))
      throw new ValidationError(`The backup has no file for ${String(v.storageKey)}.`);
  }
  return { rows, mediaKeys };
}

/** Writes the archive's photo files to storage; the archive has been validated, so this only copies. */
async function putMedia(path: string, storage: MediaStorage): Promise<number> {
  const { entries } = await archiveOf(path);
  let n = 0;
  for await (const entry of entries) {
    if (!entry.name.startsWith('media/')) continue;
    await storage.put(entry.name.slice('media/'.length), await collect(entry.body, MAX_FILE_BYTES));
    n++;
  }
  return n;
}

export interface Restorer {
  /** The caller has already checked the user is the admin and the content type. */
  restore(
    body: ReadableStream<Uint8Array> | null,
    contentLength: number | null,
    adminId: string,
  ): Promise<RestoreResult>;
}

/** One restore at a time per process: a second concurrent one is a conflict. */
export function createRestorer({ db, storage, maxBytes = MAX_RESTORE_BYTES }: RestoreDeps): Restorer {
  let busy = false;
  return {
    async restore(
      body: ReadableStream<Uint8Array> | null,
      contentLength: number | null,
      adminId: string,
    ): Promise<RestoreResult> {
      if (busy) throw new ConflictError('A restore is already running. Wait for it to finish.');
      busy = true;
      let dir: string | undefined;
      try {
        dir = await mkdtemp(join(tmpdir(), 'tanoor-restore-'));
        if (!body) throw new ValidationError('Send the backup file as the request body.');
        if (contentLength !== null && contentLength > maxBytes) throw tooLarge(maxBytes);
        const path = join(dir, 'upload.tar.gz');
        await saveUpload(body, path, maxBytes);
        const { rows } = await validate(path, await repo.countMigrations(db));
        const files = await putMedia(path, storage);
        const restored = await db.transaction((tx) => repo.replaceInstance(tx, rows));
        log.info('instance restored', { adminId, rows: restored, mediaFiles: files });
        return { restored, signedOut: true };
      } catch (err) {
        if (err instanceof ValidationError || err instanceof ConflictError) {
          log.warn('restore refused', { adminId, reason: err.message });
        }
        throw err;
      } finally {
        busy = false;
        if (dir) await rm(dir, { recursive: true, force: true });
      }
    },
  };
}
