// A small streaming ustar writer and reader (ADR for E06 Decision 12), so backups and exports need no
// dependency. Regular files only; names are plain relative paths of at most 100 bytes (no prefix field)
// and entries up to 8 GiB - 1 (11 octal digits). The reader is strict: anything unexpected is a
// ValidationError, because it parses files an admin uploaded.
import { ValidationError } from '../errors';

const BLOCK = 512;
export const MAX_NAME_BYTES = 100;
export const MAX_ENTRY_BYTES = 8 ** 11 - 1;

/** Plain relative path: segments of letters, digits, `.`, `_`, `-`, never starting with a dot, so no `..`. */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;

export function isSafeName(name: string): boolean {
  return name.length <= MAX_NAME_BYTES && SAFE_NAME.test(name);
}

export interface TarFile {
  name: string;
  size: number;
  body: Uint8Array | AsyncIterable<Uint8Array>;
}

export interface TarEntry {
  name: string;
  size: number;
  /** The file's bytes in chunks. Read it before asking for the next entry, or the reader skips what is left. */
  body: AsyncGenerator<Uint8Array>;
}

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

/** One 512-byte ustar header. Does not check the name: the writer does (tests build hostile ones with it). */
export function tarHeader(name: string, size: number): Uint8Array {
  const h = new Uint8Array(BLOCK);
  const put = (text: string, at: number): void => void h.set(enc.encode(text), at);
  put(name, 0);
  put('0000644\0', 100);
  put('0000000\0', 108);
  put('0000000\0', 116);
  put(`${size.toString(8).padStart(11, '0')}\0`, 124);
  put('00000000000\0', 136);
  put('        ', 148);
  put('0', 156);
  put('ustar\0', 257);
  put('00', 263);
  const sum = h.reduce((a, b) => a + b, 0);
  put(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}

const padding = (size: number): Uint8Array => new Uint8Array((BLOCK - (size % BLOCK)) % BLOCK);

/** The tar bytes of `files`, in order. A body whose length differs from `size` throws. */
export async function* tarChunks(files: AsyncIterable<TarFile> | Iterable<TarFile>): AsyncGenerator<Uint8Array> {
  for await (const f of files) {
    if (!isSafeName(f.name)) throw new Error(`invalid archive name: ${JSON.stringify(f.name)}`);
    if (!Number.isInteger(f.size) || f.size < 0 || f.size > MAX_ENTRY_BYTES) {
      throw new Error(`invalid archive entry size for ${f.name}`);
    }
    yield tarHeader(f.name, f.size);
    let written = 0;
    if (f.body instanceof Uint8Array) {
      written = f.body.length;
      if (written > 0) yield f.body;
    } else {
      for await (const chunk of f.body) {
        written += chunk.length;
        yield chunk;
      }
    }
    if (written !== f.size) throw new Error(`archive entry ${f.name} is ${written} bytes, declared ${f.size}`);
    yield padding(f.size);
  }
  yield new Uint8Array(BLOCK * 2);
}

const truncated = (): ValidationError => new ValidationError('The archive is cut short.');

// Pulls bytes from the source; counts everything read against a cap (a gzip bomb stops here).
class Reader {
  private buf: Uint8Array = new Uint8Array(0);
  private readonly it: AsyncIterator<Uint8Array>;
  private total = 0;
  constructor(
    source: AsyncIterable<Uint8Array>,
    private readonly maxBytes: number,
  ) {
    this.it = source[Symbol.asyncIterator]();
  }

  /** Up to `max` bytes (at least one); throws when the source ends first. */
  async next(max: number): Promise<Uint8Array> {
    let chunk = this.buf;
    while (chunk.length === 0) {
      const r = await this.it.next();
      if (r.done) throw truncated();
      chunk = r.value;
      this.total += chunk.length;
      if (this.total > this.maxBytes) throw new ValidationError('The archive is too large.');
    }
    this.buf = chunk.subarray(Math.min(max, chunk.length));
    return chunk.subarray(0, max);
  }

  async exact(n: number): Promise<Uint8Array> {
    const out = new Uint8Array(n);
    let at = 0;
    while (at < n) {
      const c = await this.next(n - at);
      out.set(c, at);
      at += c.length;
    }
    return out;
  }

  async skip(n: number): Promise<void> {
    while (n > 0) n -= (await this.next(n)).length;
  }
}

const field = (h: Uint8Array, from: number, len: number): string => {
  const raw = h.subarray(from, from + len);
  const end = raw.indexOf(0);
  try {
    return dec.decode(end === -1 ? raw : raw.subarray(0, end));
  } catch {
    throw new ValidationError('The archive is damaged (bad header).');
  }
};

function parseHeader(h: Uint8Array): { name: string; size: number } {
  const stored = Number.parseInt(field(h, 148, 8).trim(), 8);
  const copy = h.slice();
  copy.fill(0x20, 148, 156);
  if (stored !== copy.reduce((a, b) => a + b, 0)) throw new ValidationError('The archive is damaged (bad header).');
  const type = h[156];
  if (type !== 0x30 && type !== 0) throw new ValidationError('The archive holds something other than plain files.');
  if (field(h, 345, 155) !== '') throw new ValidationError('The archive has an unsupported long name.');
  const name = field(h, 0, 100);
  if (!isSafeName(name)) throw new ValidationError(`The archive has an unsafe file name: ${JSON.stringify(name)}.`);
  const sizeText = field(h, 124, 12).trim();
  if (!/^[0-7]+$/.test(sizeText)) throw new ValidationError('The archive is damaged (bad size).');
  return { name, size: Number.parseInt(sizeText, 8) };
}

/**
 * The entries of a tar stream, one at a time. Rejects duplicate names, unsafe names, bad checksums,
 * anything but regular files, a stream cut short, and more than `maxBytes` in total.
 */
export async function* readTar(
  source: AsyncIterable<Uint8Array>,
  opts: { maxBytes?: number } = {},
): AsyncGenerator<TarEntry> {
  const r = new Reader(source, opts.maxBytes ?? Number.POSITIVE_INFINITY);
  const seen = new Set<string>();
  for (;;) {
    const h = await r.exact(BLOCK);
    if (h.every((b) => b === 0)) {
      await r.exact(BLOCK); // the second end-of-archive block; a stream cut after one is truncated
      return;
    }
    const { name, size } = parseHeader(h);
    if (seen.has(name)) throw new ValidationError(`The archive lists ${name} twice.`);
    seen.add(name);
    const state = { left: size };
    const body = (async function* (): AsyncGenerator<Uint8Array> {
      while (state.left > 0) {
        const c = await r.next(state.left);
        state.left -= c.length;
        yield c;
      }
    })();
    yield { name, size, body };
    await r.skip(state.left + padding(size).length);
  }
}
