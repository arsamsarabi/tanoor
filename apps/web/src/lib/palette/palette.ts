// Applies the colour palette to <html> (data-palette, and the `dark` class for Tailwind's dark: variant),
// remembers the user's choice in this browser, and follows system light/dark changes while on "system".
import {
  type Palette,
  type PalettePreference,
  parsePalettePreference,
  resolvePalette,
  type Scheme,
} from '@/services/palettes';

const STORAGE_KEY = 'tanoor-palette';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function systemScheme(): Scheme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function getPalettePreference(): PalettePreference {
  try {
    return parsePalettePreference(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'system'; // storage blocked (private mode)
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

/** Saves the user's choice and shows it. */
export function setPalettePreference(preference: PalettePreference): Palette {
  try {
    if (preference === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
  return applyPalette();
}

/** Call once before the app renders. */
export function initPalette(): void {
  applyPalette();
  window.matchMedia(DARK_QUERY).addEventListener('change', () => {
    if (getPalettePreference() === 'system') applyPalette();
  });
}
