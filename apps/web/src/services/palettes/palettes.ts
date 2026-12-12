// The colour palettes the web app ships. A palette family (Dusk, Ember, Catppuccin, Frappé, Gruvbox) has a light and a dark palette;
// each palette is a CSS file in src/styles/palettes/<family>-<scheme>.css that sets every colour token.
// Adding a family means adding its two files, their @imports in globals.css and one entry in FAMILIES.

export type Scheme = 'light' | 'dark';

export const FAMILY_IDS = ['dusk', 'ember', 'catppuccin', 'frappe', 'gruvbox'] as const;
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
    id: 'dusk',
    swatches: {
      light: ['#fcf9ec', '#00105b', '#e8a823', '#c9b5e0'],
      dark: ['#03051a', '#fcf9ec', '#f0b84a', '#6061b6'],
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

export const DEFAULT_FAMILY: FamilyId = 'dusk';

export const PALETTES: readonly Palette[] = FAMILIES.flatMap((f) =>
  (['light', 'dark'] as const).map((scheme) => ({ id: `${f.id}-${scheme}` as PaletteId, family: f.id, scheme })),
);

/** Light or dark: follow the system's setting, or always one. */
export type Mode = 'system' | Scheme;

/** What the user chose, kept per browser. */
export interface PalettePreference {
  readonly family: FamilyId;
  readonly mode: Mode;
}

export function isFamilyId(value: unknown): value is FamilyId {
  return FAMILY_IDS.some((id) => id === value);
}

/**
 * A stored preference, with defaults for anything missing or unknown. `mode` also reads the values stored
 * before families existed ('dusk-light', 'dusk-dark'), so an old choice of dark stays dark.
 * @example parsePalettePreference('ember', 'dusk-dark') // → { family: 'ember', mode: 'dark' }
 */
export function parsePalettePreference(family: unknown, mode: unknown): PalettePreference {
  const legacy = typeof mode === 'string' ? mode.replace(/^dusk-/, '') : mode;
  return {
    family: isFamilyId(family) ? family : DEFAULT_FAMILY,
    mode: legacy === 'light' || legacy === 'dark' ? legacy : 'system',
  };
}

/**
 * The palette to show.
 * @example resolvePalette({ family: 'ember', mode: 'system' }, 'dark') // → ember-dark
 */
export function resolvePalette(preference: PalettePreference, systemScheme: Scheme): Palette {
  const scheme = preference.mode === 'system' ? systemScheme : preference.mode;
  const palette = PALETTES.find((p) => p.family === preference.family && p.scheme === scheme);
  if (!palette) throw new Error(`Unknown palette: ${preference.family}-${scheme}`);
  return palette;
}
