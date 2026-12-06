import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { PALETTES, parsePalettePreference, resolvePalette, SYSTEM_PALETTES } from './palettes';

const stylesDir = new URL('../../styles/', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, stylesDir), 'utf8');

test('"system" follows the system scheme; a chosen palette ignores it', () => {
  expect(resolvePalette('system', 'light').id).toBe('plum-light');
  expect(resolvePalette('system', 'dark').id).toBe('plum-dark');
  expect(resolvePalette('plum-dark', 'light').id).toBe('plum-dark');
});

test('a missing or unknown stored preference falls back to "system"', () => {
  expect(parsePalettePreference(null)).toBe('system');
  expect(parsePalettePreference('neon')).toBe('system');
  expect(parsePalettePreference('plum-light')).toBe('plum-light');
});

test('palette ids are unique and the system defaults match their scheme', () => {
  expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length);
  expect(resolvePalette(SYSTEM_PALETTES.light, 'dark').scheme).toBe('light');
  expect(resolvePalette(SYSTEM_PALETTES.dark, 'light').scheme).toBe('dark');
});

// Every colour token the Tailwind theme reads must be set by every palette, or that palette shows gaps.
const themeTokens = [...read('globals.css').matchAll(/var\(--([a-z0-9-]+)\)/g)]
  .map((match) => match[1])
  .filter((token): token is string => !!token && !token.startsWith('font') && !token.startsWith('radius'));

test.each(PALETTES.map((p) => [p.id, p.scheme]))('palette %s sets every theme token and its scheme', (id, scheme) => {
  const css = read(`palettes/${id}.css`);
  expect(css).toContain(`[data-palette="${id}"]`);
  expect(css).toContain(`color-scheme: ${scheme};`);
  expect(themeTokens.length).toBeGreaterThan(20);
  for (const token of themeTokens) expect(css).toContain(`--${token}:`);
  expect(read('globals.css')).toContain(`@import "./palettes/${id}.css";`);
});
