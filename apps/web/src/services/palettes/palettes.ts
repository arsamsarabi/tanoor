// The colour palettes the web app ships. Each one is a CSS file in src/styles/palettes/<id>.css that
// sets every colour token; adding a palette means adding that file, its id to PaletteId and one entry in PALETTES.

export type Scheme = 'light' | 'dark';

export type PaletteId = 'dusk-light' | 'dusk-dark';

export interface Palette {
  readonly id: PaletteId;
  /** Whether the palette is light or dark; drives `color-scheme` and Tailwind's `dark:` variant. */
  readonly scheme: Scheme;
}

export const PALETTES: readonly Palette[] = [
  { id: 'dusk-light', scheme: 'light' },
  { id: 'dusk-dark', scheme: 'dark' },
];

/** What the user chose: follow the system's light or dark setting, or one palette. */
export type PalettePreference = 'system' | PaletteId;

/** The palettes "system" resolves to. */
export const SYSTEM_PALETTES: Readonly<Record<Scheme, PaletteId>> = { light: 'dusk-light', dark: 'dusk-dark' };

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((palette) => palette.id === value);
}

/** A stored preference, or "system" when it is missing or names a palette that no longer exists. */
export function parsePalettePreference(value: unknown): PalettePreference {
  return isPaletteId(value) ? value : 'system';
}

/**
 * The palette to show.
 * @example resolvePalette('system', 'dark') // → dusk-dark
 */
export function resolvePalette(preference: PalettePreference, systemScheme: Scheme): Palette {
  const id = preference === 'system' ? SYSTEM_PALETTES[systemScheme] : preference;
  const palette = PALETTES.find((p) => p.id === id);
  if (!palette) throw new Error(`Unknown palette: ${id}`);
  return palette;
}
