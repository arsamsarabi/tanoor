// Applies the colour palette to <html> (data-palette, and the `dark` class for Tailwind's dark: variant),
// remembers the user's choice in this browser, and follows system light/dark changes while on "system".
import {
  type FamilyId,
  type Mode,
  type Palette,
  type PalettePreference,
  parsePalettePreference,
  resolvePalette,
  type Scheme,
} from '@/services/palettes';

// The mode keeps the key it had before families existed, so an old light or dark choice carries over.
const MODE_KEY = 'tanoor-palette';
const FAMILY_KEY = 'tanoor-palette-family';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function systemScheme(): Scheme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function getPalettePreference(): PalettePreference {
  try {
    return parsePalettePreference(localStorage.getItem(FAMILY_KEY), localStorage.getItem(MODE_KEY));
  } catch {
    return parsePalettePreference(null, null); // storage blocked (private mode)
  }
}

/** Shows the palette for the saved preference and the current system scheme. */
export function applyPalette(): Palette {
  const palette = resolvePalette(getPalettePreference(), systemScheme());
  const root = document.documentElement;
  root.dataset.palette = palette.id;
  root.classList.toggle('dark', palette.scheme === 'dark');
  return palette;
}

function store(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
}

/** Saves the light or dark choice and shows it. */
export function setPaletteMode(mode: Mode): Palette {
  store(MODE_KEY, mode === 'system' ? null : mode);
  return applyPalette();
}

/** Saves the palette family and shows it. */
export function setPaletteFamily(family: FamilyId): Palette {
  store(FAMILY_KEY, family);
  return applyPalette();
}

/** Call once before the app renders. */
export function initPalette(): void {
  applyPalette();
  window.matchMedia(DARK_QUERY).addEventListener('change', () => {
    if (getPalettePreference().mode === 'system') applyPalette();
  });
}
