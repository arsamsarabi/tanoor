// Applies the colour palette to <html> (data-palette, and the `dark` class for Tailwind's dark: variant) and
// remembers the user's choice in this browser. With no choice, it follows the system's light or dark setting.
import {
  type Palette,
  type PaletteId,
  type PalettePreference,
  parsePalettePreference,
  resolvePalette,
  type Scheme,
} from '@/services/palettes';

// Holds a palette id. It is also the key older versions kept their light/dark mode in; those values still read.
const PALETTE_KEY = 'tanoor-palette';
// Older versions kept the family apart; it is read for migration and dropped on the next choice.
const FAMILY_KEY = 'tanoor-palette-family';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function systemScheme(): Scheme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function getPalettePreference(): PalettePreference {
  try {
    return parsePalettePreference(localStorage.getItem(PALETTE_KEY), localStorage.getItem(FAMILY_KEY), systemScheme());
  } catch {
    return null; // storage blocked (private mode)
  }
}

/** The palette showing now: the saved choice, else the first palette of the system's scheme. */
export function currentPalette(): Palette {
  return resolvePalette(getPalettePreference(), systemScheme());
}

/** Shows the palette for the saved preference and the current system scheme. */
export function applyPalette(): Palette {
  const palette = currentPalette();
  const root = document.documentElement;
  root.dataset.palette = palette.id;
  root.classList.toggle('dark', palette.scheme === 'dark');
  return palette;
}

/** Saves the chosen palette and shows it. */
export function setPalette(id: PaletteId): Palette {
  try {
    localStorage.setItem(PALETTE_KEY, id);
    localStorage.removeItem(FAMILY_KEY);
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
  return applyPalette();
}

/** Forgets the choice, so the palette follows the system's light or dark setting again. */
export function followSystem(): Palette {
  try {
    localStorage.removeItem(PALETTE_KEY);
    localStorage.removeItem(FAMILY_KEY);
  } catch {
    // Storage blocked: nothing was saved.
  }
  return applyPalette();
}

/** Call once before the app renders. */
export function initPalette(): void {
  applyPalette();
  // Re-applying is harmless with a saved choice, and is what follows the system without one.
  window.matchMedia(DARK_QUERY).addEventListener('change', () => applyPalette());
}
