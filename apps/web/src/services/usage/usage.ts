// Plain-language figures for the soft-limit meters.
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** 1536 -> "1.5 KB". Binary units, one decimal from KB up. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < UNITS.length - 1) {
    value /= 1024;
    i += 1;
  }
  return i === 0 ? `${Math.round(value)} B` : `${Math.round(value * 10) / 10} ${UNITS[i]}`;
}

/** Whole percent of the limit used; null when the meter is off (limit 0). */
export const percentOf = (used: number, limit: number): number | null =>
  limit > 0 ? Math.round((used / limit) * 100) : null;
