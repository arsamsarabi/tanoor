import { afterEach, expect, test } from 'bun:test';
import { applyPalette, initPalette, setPalette } from './palette';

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
  expect(root.dataset.palette).toBe('citron-light');
  expect(root.classList.contains('dark')).toBe(false);

  systemIs('dark');
  applyPalette();
  expect(root.dataset.palette).toBe('citron-dark');
  expect(root.classList.contains('dark')).toBe(true);
});

test('a chosen palette wins over the system and survives a reload', () => {
  systemIs('light');
  setPalette('catppuccin-dark');
  expect(root.dataset.palette).toBe('catppuccin-dark');
  expect(root.classList.contains('dark')).toBe(true);
  root.removeAttribute('data-palette');
  applyPalette();
  expect(root.dataset.palette).toBe('catppuccin-dark');
  expect(localStorage.getItem('tanoor-palette')).toBe('catppuccin-dark');
});

test('a family and mode saved by an older version become one palette', () => {
  systemIs('light');
  localStorage.setItem('tanoor-palette', 'dark');
  localStorage.setItem('tanoor-palette-family', 'ember');
  expect(applyPalette().id).toBe('ember-dark');
  setPalette('ember-dark');
  expect(localStorage.getItem('tanoor-palette-family')).toBeNull();
});

test('a dark choice saved before families existed stays dark', () => {
  systemIs('light');
  localStorage.setItem('tanoor-palette', 'citron-dark');
  expect(applyPalette().id).toBe('citron-dark');
});

test('a stale saved palette falls back to the system choice', () => {
  systemIs('dark');
  localStorage.setItem('tanoor-palette', 'retired-palette');
  localStorage.setItem('tanoor-palette-family', 'neon');
  expect(applyPalette().id).toBe('citron-dark');
});

test('with no choice, a change of system scheme switches the palette', () => {
  systemIs('light');
  initPalette();
  expect(root.dataset.palette).toBe('citron-light');
  systemIs('dark');
  for (const listener of listeners) listener();
  expect(root.dataset.palette).toBe('citron-dark');
});
