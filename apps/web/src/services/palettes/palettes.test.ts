import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { FAMILIES, PALETTES, PALETTES_BY_SCHEME, parsePalettePreference, resolvePalette } from './palettes';

const stylesDir = new URL('../../styles/', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, stylesDir), 'utf8');

test('with no choice, the first palette of the system scheme shows; a choice ignores the system', () => {
  expect(resolvePalette(null, 'light').id).toBe('citron-light');
  expect(resolvePalette(null, 'dark').id).toBe('citron-dark');
  expect(resolvePalette('gruvbox-light', 'dark').id).toBe('gruvbox-light');
});

test('stored values: missing or unknown mean no choice; older values still read', () => {
  expect(parsePalettePreference(null, null, 'dark')).toBeNull();
  expect(parsePalettePreference('neon', 'sepia', 'dark')).toBeNull();
  expect(parsePalettePreference('ember-dark', null, 'light')).toBe('ember-dark');
  expect(parsePalettePreference('dark', 'ember', 'light')).toBe('ember-dark');
  expect(parsePalettePreference('light', null, 'dark')).toBe('citron-light');
  expect(parsePalettePreference(null, 'ember', 'dark')).toBe('ember-dark');
  expect(parsePalettePreference('dusk-dark', null, 'light')).toBe('citron-dark');
});

test('the palettes are split by scheme, each led by Citron', () => {
  expect(PALETTES_BY_SCHEME.light.map((p) => p.scheme)).toEqual(PALETTES_BY_SCHEME.light.map(() => 'light'));
  expect(PALETTES_BY_SCHEME.dark[0]?.id).toBe('citron-dark');
});

test('every family has a light and a dark palette, with unique ids', () => {
  expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length);
  expect(PALETTES).toHaveLength(FAMILIES.length * 2);
});

test.each(FAMILIES.map((f) => [f.id, f]))("family %s's picker swatches are colours its palettes use", (id, family) => {
  for (const scheme of ['light', 'dark'] as const) {
    const css = read(`palettes/${id}-${scheme}.css`);
    for (const hex of family.swatches[scheme]) expect(css).toContain(hex);
  }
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

// WCAG 2.2 contrast: text pairs at least 4.5:1 (AA), focus rings and input borders at least 3:1.
function tokens(css: string): Record<string, string> {
  return Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const TEXT_PAIRS = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['primary-foreground', 'primary-hover'],
  ['secondary-foreground', 'secondary'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
  ['accent-foreground', 'accent'],
  ['destructive', 'background'],
  ['destructive', 'card'],
  ['dock-foreground', 'dock'],
  ['dock-hover-foreground', 'dock-hover'],
  ['sidebar-foreground', 'sidebar'],
  ['sidebar-primary-foreground', 'sidebar-primary'],
  ['sidebar-accent-foreground', 'sidebar-accent'],
] as const;
const NON_TEXT_PAIRS = [
  ['ring', 'background'],
  ['ring', 'card'],
  ['input', 'background'],
  ['input', 'card'],
  // The dock floats over the page, so its edge must show, and focus rings sit on it.
  ['dock-border', 'background'],
  ['dock-ring', 'dock'],
  // The hover pill must stand out from the dock it sits on.
  ['dock-hover', 'dock'],
] as const;

test.each(PALETTES.map((p) => [p.id]))('palette %s meets WCAG contrast', (id) => {
  const t = tokens(read(`palettes/${id}.css`));
  const failures = [
    ...TEXT_PAIRS.map(([fg, bg]) => [fg, bg, 4.5] as const),
    ...NON_TEXT_PAIRS.map(([fg, bg]) => [fg, bg, 3] as const),
  ]
    .map(([fg, bg, min]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(t[fg] ?? '', t[bg] ?? ''), min }))
    .filter((r) => !(r.ratio >= r.min));
  expect(failures).toEqual([]);
});

// The destructive button is `text-destructive` on a 10-20% wash of itself over the card (shadcn's variant).
const mixHex = (a: string, b: string, t: number): string =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(Number.parseInt(a.slice(i, i + 2), 16) * (1 - t) + Number.parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

test.each(PALETTES.map((p) => [p.id]))('palette %s: destructive text is readable on its own wash', (id) => {
  const t = tokens(read(`palettes/${id}.css`));
  for (const wash of [0.1, 0.2]) {
    const bg = mixHex(t.card ?? '', t.destructive ?? '', wash);
    expect(contrast(t.destructive ?? '', bg)).toBeGreaterThanOrEqual(4.5);
  }
});
