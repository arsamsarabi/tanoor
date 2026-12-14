// The colour palettes the web app ships. A palette family (Citron, Ember, Catppuccin, Frappé, Gruvbox) has a light and a dark palette;
// each palette is a CSS file in src/styles/palettes/<family>-<scheme>.css that sets every colour token.
// Adding a family means adding its two files, their @imports in globals.css and one entry in FAMILIES.

export type Scheme = 'light' | 'dark';

export const FAMILY_IDS = ['citron', 'ember', 'catppuccin', 'frappe', 'gruvbox'] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];
export type PaletteId = `${FamilyId}-${Scheme}`;

export interface Palette {
  readonly id: PaletteId;
  readonly family: FamilyId;
  /** Whether the palette is light or dark; drives `color-scheme` and Tailwind's `dark:` variant. */
  readonly scheme: Scheme;
}

export interface Family {
  readonly id: FamilyId;
  /** The colours a picker shows for it, light palette first: background, foreground, primary, secondary. */
  readonly swatches: Readonly<Record<Scheme, readonly string[]>>;
}

/** The default family first. */
export const FAMILIES: readonly Family[] = [
  {
    id: 'citron',
    swatches: {
      light: ['#f6f3f3', '#46344e', '#faed26', '#d9cdce'],
      dark: ['#1c141f', '#f4f0f2', '#faed26', '#5a5560'],
    },
  },
  {
    id: 'ember',
    swatches: {
      light: ['#f7f1e6', '#2a1d17', '#a8432a', '#e8b04b'],
      dark: ['#17110e', '#f3e9da', '#e8875c', '#4a3328'],
    },
  },
  {
    id: 'catppuccin',
    swatches: {
      light: ['#e6e9ef', '#4c4f69', '#8839ef', '#ccd0da'],
      dark: ['#181825', '#cdd6f4', '#cba6f7', '#45475a'],
    },
  },
  {
    id: 'frappe',
    swatches: {
      light: ['#e6e9ef', '#4c4f69', '#1e66f5', '#ccd0da'],
      dark: ['#292c3c', '#c6d0f5', '#8caaee', '#51576d'],
    },
  },
  {
    id: 'gruvbox',
    swatches: {
      light: ['#fbf1c7', '#3c3836', '#79740e', '#d5c4a1'],
      dark: ['#1d2021', '#ebdbb2', '#b8bb26', '#504945'],
    },
  },
];

export const DEFAULT_FAMILY: FamilyId = 'citron';

export const PALETTES: readonly Palette[] = FAMILIES.flatMap((f) =>
  (['light', 'dark'] as const).map((scheme) => ({ id: `${f.id}-${scheme}` as PaletteId, family: f.id, scheme })),
);

export function isFamilyId(value: unknown): value is FamilyId {
  return FAMILY_IDS.some((id) => id === value);
}

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((p) => p.id === value);
}

/** The light palettes and the dark palettes, each in family order: the first of each is the default for its scheme. */
export const PALETTES_BY_SCHEME: Readonly<Record<Scheme, readonly Palette[]>> = {
  light: PALETTES.filter((p) => p.scheme === 'light'),
  dark: PALETTES.filter((p) => p.scheme === 'dark'),
};

/** The palette chosen by the person, kept per browser; null until they choose, when the system's scheme decides. */
export type PalettePreference = PaletteId | null;

/**
 * A stored preference, read from this version's value or from older ones: a palette id ('citron-dark'), a
 * mode ('light' or 'dark') beside a family, or a family alone, which meant "that family in the system's scheme".
 * @example parsePalettePreference('dark', 'ember', 'light') // → 'ember-dark'
 */
export function parsePalettePreference(
  stored: unknown,
  legacyFamily: unknown,
  systemScheme: Scheme,
): PalettePreference {
  if (isPaletteId(stored)) return stored;
  // Dusk became Citron: a saved Dusk choice keeps its scheme.
  if (stored === 'dusk-light' || stored === 'dusk-dark') return stored.replace('dusk', 'citron') as PaletteId;
  const family = isFamilyId(legacyFamily) ? legacyFamily : null;
  if (stored === 'light' || stored === 'dark') return `${family ?? DEFAULT_FAMILY}-${stored}`;
  return family && family !== DEFAULT_FAMILY ? `${family}-${systemScheme}` : null;
}

/**
 * The palette to show: the chosen one, else the first of the system's scheme.
 * @example resolvePalette(null, 'dark') // → citron-dark
 */
export function resolvePalette(preference: PalettePreference, systemScheme: Scheme): Palette {
  const palette = PALETTES.find((p) => p.id === preference) ?? PALETTES_BY_SCHEME[systemScheme][0];
  if (!palette) throw new Error(`No ${systemScheme} palette`);
  return palette;
}
