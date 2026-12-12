import { expect, test } from 'bun:test';
import { ValidationError } from '../errors';
import { collect, digest, gunzip, gzipStream, openArchive, sha256Hex } from './archive';
import { readTar, type TarFile, tarChunks, tarHeader } from './tar';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);

async function bytesOf(chunks: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  return collect(chunks, Number.POSITIVE_INFINITY);
}
const tarOf = (files: TarFile[]): Promise<Uint8Array> => bytesOf(tarChunks(files));
const file = (name: string, body: string): TarFile => ({ name, size: text(body).length, body: text(body) });
async function* once(b: Uint8Array): AsyncGenerator<Uint8Array> {
  yield b;
}
/** The same bytes as 1-byte-wide to 700-byte-wide chunks, to exercise the reader's buffering. */
async function* chopped(b: Uint8Array, width: number): AsyncGenerator<Uint8Array> {
  for (let i = 0; i < b.length; i += width) yield b.subarray(i, i + width);
}
async function readAll(src: AsyncIterable<Uint8Array>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for await (const e of readTar(src)) out[e.name] = new TextDecoder().decode(await bytesOf(e.body));
  return out;
}

test('entries round trip, whatever the chunking, including empty and block-sized ones', async () => {
  const files = [file('manifest.json', '{}'), file('data/a.json', ''), file('media/x/y-v1.webp', 'z'.repeat(512))];
  const tar = await tarOf(files);
  expect(tar.length % 512).toBe(0);
  for (const width of [1, 7, 512, 700, tar.length]) {
    expect(await readAll(chopped(tar, width))).toEqual({
      'manifest.json': '{}',
      'data/a.json': '',
      'media/x/y-v1.webp': 'z'.repeat(512),
    });
  }
});

test('a streamed body round trips through gzip', async () => {
  async function* body(): AsyncGenerator<Uint8Array> {
    yield text('hello ');
    yield text('world');
  }
  const gz = await bytesOf(gzipStream(tarChunks([{ name: 'a.txt', size: 11, body: body() }])));
  expect(await readAll(gunzip(once(gz)))).toEqual({ 'a.txt': 'hello world' });
});

test('the writer refuses unsafe or long names and a wrong declared size', async () => {
  for (const name of ['../x', '/etc/x', 'a//b', 'a/../b', 'a\\b', '.hidden', 'a/', '', 'x'.repeat(101)]) {
    await expect(tarOf([file(name, 'x')])).rejects.toThrow('invalid archive name');
  }
  await expect(tarOf([file('x'.repeat(100), 'ok')])).resolves.toBeDefined();
  await expect(tarOf([{ name: 'a', size: 5, body: text('abc') }])).rejects.toThrow('declared 5');
});

test('a truncated archive is rejected wherever it is cut', async () => {
  const tar = await tarOf([file('a.txt', 'x'.repeat(700)), file('b.txt', 'y')]);
  for (const cut of [0, 100, 512, 600, 1300, tar.length - 1024, tar.length - 513, tar.length - 1]) {
    await expect(readAll(once(tar.subarray(0, cut)))).rejects.toBeInstanceOf(ValidationError);
  }
});

test('a hostile name in a header is rejected', async () => {
  const bad = (name: string): Uint8Array => {
    const h = tarHeader(name, 0);
    return Uint8Array.from([...h, ...new Uint8Array(1024)]);
  };
  for (const name of ['../x', '/abs', 'a/../b', 'a//b']) {
    await expect(readAll(once(bad(name)))).rejects.toThrow('unsafe file name');
  }
});

test('duplicate names are rejected', async () => {
  const tar = await tarOf([file('a.txt', '1'), file('a.txt', '2')]);
  await expect(readAll(once(tar))).rejects.toThrow('twice');
});

test('a header with a bad checksum, or a link entry, is rejected', async () => {
  const tar = (await tarOf([file('a.txt', 'x')])).slice();
  tar[5] = (tar[5] ?? 0) ^ 1; // flip a bit in the name
  await expect(readAll(once(tar))).rejects.toThrow('bad header');
  const link = (await tarOf([file('a.txt', 'x')])).slice();
  link[156] = 0x32; // symlink; fix the checksum so only the type is wrong
  const sum = Array.from(link.subarray(0, 512)).reduce((a, b, i) => a + (i >= 148 && i < 156 ? 0x20 : b), 0);
  link.set(text(`${sum.toString(8).padStart(6, '0')}\0 `), 148);
  await expect(readAll(once(link))).rejects.toThrow('other than plain files');
});

test('an archive over the byte cap is rejected', async () => {
  const tar = await tarOf([file('a.txt', 'x'.repeat(5000))]);
  const it = readTar(once(tar), { maxBytes: 2000 });
  await expect(it.next().then((e) => (e.done ? null : bytesOf(e.value.body)))).rejects.toThrow('too large');
});

test('the manifest must come first and be JSON', async () => {
  const wrong = await tarOf([file('a.txt', '1'), file('manifest.json', '{}')]);
  await expect(openArchive(once(wrong))).rejects.toThrow('does not start with manifest.json');
  const empty = await bytesOf(tarChunks([]));
  await expect(openArchive(once(empty))).rejects.toThrow('does not start with manifest.json');
  const junk = await tarOf([file('manifest.json', 'nope')]);
  await expect(openArchive(once(junk))).rejects.toThrow('not valid JSON');
  const ok = await openArchive(once(await tarOf([file('manifest.json', '{"a":1}'), file('data/x.json', '[]')])));
  expect(ok.manifest).toEqual({ a: 1 });
  const rest: string[] = [];
  for await (const e of ok.entries) rest.push(e.name);
  expect(rest).toEqual(['data/x.json']);
});

test('a flipped bit in a body changes its sha256', async () => {
  const body = text('some photo bytes');
  const tar = (await tarOf([file('m.bin', 'some photo bytes')])).slice();
  tar[512 + 3] = (tar[512 + 3] ?? 0) ^ 1;
  const [entry] = await (async () => {
    const out = [];
    for await (const e of readTar(once(tar))) out.push(await digest(e.body));
    return out;
  })();
  expect(entry?.sha256).not.toBe(sha256Hex(body));
  expect(entry?.bytes).toBe(body.length);
});

test('bad gzip is a ValidationError', async () => {
  await expect(bytesOf(gunzip(once(text('definitely not gzip'))))).rejects.toBeInstanceOf(ValidationError);
});

test('a name that is not valid UTF-8 is a damaged header, not a crash', async () => {
  const h = tarHeader('a.txt', 0);
  h[1] = 0xff;
  h.fill(0x20, 148, 156);
  const sum = h.reduce((a, b) => a + b, 0);
  h.set(text(`${sum.toString(8).padStart(6, '0')}\0 `), 148);
  await expect(readAll(once(Uint8Array.from([...h, ...new Uint8Array(1024)])))).rejects.toThrow('bad header');
});
