import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC = join(import.meta.dir, '../../../public');
const manifest = JSON.parse(readFileSync(join(PUBLIC, 'manifest.webmanifest'), 'utf8')) as Record<string, unknown> & {
  icons: { src: string; sizes: string; purpose?: string }[];
};

test('the manifest has what Chrome needs to offer an install', () => {
  expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone', lang: 'en' });
  expect(manifest.name).toBeTruthy();
  expect(manifest.short_name).toBeTruthy();
  expect(manifest.theme_color).toBe('#fcf9ec');
  expect(manifest.background_color).toBe('#fcf9ec');
  const sizes = manifest.icons.map((i) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
});

test('every icon file exists', () => {
  for (const icon of manifest.icons) expect(existsSync(join(PUBLIC, icon.src))).toBe(true);
});

test('index.html links the one manifest, with no media switch', () => {
  const html = readFileSync(join(import.meta.dir, '../../../index.html'), 'utf8');
  expect(html.match(/rel="manifest"[^>]*/g)).toEqual(['rel="manifest" href="/manifest.webmanifest" /']);
});
