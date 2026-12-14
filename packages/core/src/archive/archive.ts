// What backups and exports share on top of tar: gzip, sha256, and a manifest-first reader.
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { pipeline, Readable } from 'node:stream';
import { pipeline as piped } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { ValidationError } from '../errors';
import { readTar, type TarEntry } from './tar';

export const MANIFEST_NAME = 'manifest.json';
export const MAX_MANIFEST_BYTES = 8 * 1024 * 1024;

export const sha256Hex = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');

/** Reads a body to the end: its length and sha256, without keeping the bytes. */
export async function digest(body: AsyncIterable<Uint8Array>): Promise<{ bytes: number; sha256: string }> {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const c of body) {
    hash.update(c);
    bytes += c.length;
  }
  return { bytes, sha256: hash.digest('hex') };
}

/** A whole body in memory; more than `max` bytes is a ValidationError (for the small JSON entries). */
export async function collect(body: AsyncIterable<Uint8Array>, max: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const c of body) {
    size += c.length;
    if (size > max) throw new ValidationError('An entry in the archive is too large.');
    parts.push(c);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Streams a request body to `path`, throwing `tooLarge()` as soon as it passes `max` bytes. */
export async function saveUpload(
  body: ReadableStream<Uint8Array>,
  path: string,
  max: number,
  tooLarge: () => Error,
): Promise<void> {
  let total = 0;
  await piped(
    Readable.fromWeb(body as import('node:stream/web').ReadableStream<Uint8Array>),
    async function* (src: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
      for await (const chunk of src) {
        total += chunk.length;
        if (total > max) throw tooLarge();
        yield chunk;
      }
    },
    createWriteStream(path),
  );
}

/** gzip of `chunks` as a Node stream. A failure in the source destroys the stream with that error. */
export function gzipStream(chunks: AsyncIterable<Uint8Array>): Readable {
  const gz = createGzip();
  pipeline(Readable.from(chunks), gz, () => {});
  return gz;
}

/** The decompressed bytes of a gzip stream; bad gzip is a ValidationError. */
export async function* gunzip(source: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  const out = createGunzip();
  pipeline(Readable.from(source), out, () => {});
  try {
    for await (const c of out) yield c;
  } catch (err) {
    if ((err as { code?: string }).code?.startsWith('Z_'))
      throw new ValidationError('That is not a valid gzip archive.');
    throw err;
  }
}

/** Opens a tar whose first entry must be `manifest.json`; returns it parsed (not validated) and the rest. */
export async function openArchive(
  tar: AsyncIterable<Uint8Array>,
  opts: { maxBytes?: number } = {},
): Promise<{ manifest: unknown; entries: AsyncIterable<TarEntry> }> {
  const it = readTar(tar, opts);
  const first = await it.next();
  if (first.done || first.value.name !== MANIFEST_NAME) {
    throw new ValidationError('The archive does not start with manifest.json.');
  }
  const bytes = await collect(first.value.body, MAX_MANIFEST_BYTES);
  let manifest: unknown;
  try {
    manifest = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ValidationError('manifest.json is not valid JSON.');
  }
  return { manifest, entries: { [Symbol.asyncIterator]: () => it } };
}
