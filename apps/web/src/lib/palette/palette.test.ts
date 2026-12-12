import { afterEach, expect, test } from 'bun:test';
import { applyPalette, initPalette, setPaletteFamily, setPaletteMode } from './palette';

const realMatchMedia = window.matchMedia;
let listeners: (() => void)[] = [];

/** Fakes the system's light/dark setting. */
function systemIs(scheme: 'light' | 'dark'): void {
  window.matchMedia = ((query: string) => ({
    matches: scheme === 'dark' && query === '(prefers-color-scheme: dark)',
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
  })) as unknown as typeof window.matchMedia;
}

const root = document.documentElement;

afterEach(() => {
  window.matchMedia = realMatchMedia;
  listeners = [];
  localStorage.clear();
  root.removeAttribute('data-palette');
  root.classList.remove('dark');
});

test('with no saved choice, the palette follows the system scheme', () => {
  systemIs('light');
  applyPalette();
  expect(root.dataset.palette).toBe('dusk-light');
  expect(root.classList.contains('dark')).toBe(false);

  systemIs('dark');
  applyPalette();
  expect(root.dataset.palette).toBe('dusk-dark');
  expect(root.classList.contains('dark')).toBe(true);
});

test('a saved mode wins over the system and survives a reload', () => {
  systemIs('light');
  setPaletteMode('dark');
  expect(root.dataset.palette).toBe('dusk-dark');
  root.removeAttribute('data-palette');
  applyPalette();
  expect(root.dataset.palette).toBe('dusk-dark');

  setPaletteMode('system');
  expect(root.dataset.palette).toBe('dusk-light');
  expect(localStorage.getItem('tanoor-palette')).toBeNull();
});

test('a family choice keeps the mode, and the mode keeps the family', () => {
  systemIs('dark');
  setPaletteFamily('ember');
  expect(root.dataset.palette).toBe('ember-dark');
  setPaletteMode('light');
  expect(root.dataset.palette).toBe('ember-light');
});

test('a dark choice saved before families existed stays dark', () => {
  systemIs('light');
  localStorage.setItem('tanoor-palette', 'dusk-dark');
  expect(applyPalette().id).toBe('dusk-dark');
});

test('a stale saved palette falls back to the system choice', () => {
  systemIs('dark');
  localStorage.setItem('tanoor-palette', 'retired-palette');
  localStorage.setItem('tanoor-palette-family', 'neon');
  expect(applyPalette().id).toBe('dusk-dark');
});

test('on "system", a change of system scheme switches the palette', () => {
  systemIs('light');
  initPalette();
  expect(root.dataset.palette).toBe('dusk-light');
  systemIs('dark');
  for (const listener of listeners) listener();
  expect(root.dataset.palette).toBe('dusk-dark');
});
