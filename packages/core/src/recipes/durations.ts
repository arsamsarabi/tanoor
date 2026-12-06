// ISO 8601 durations, days/hours/minutes only (schema.org prepTime, cookTime, totalTime).
const DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/;

/** Whole minutes in a valid duration, else null. */
export function durationMinutes(duration: string): number | null {
  const m = DURATION.exec(duration);
  // Refuses "P" and "PT", and a "T" with nothing after it ("P1DT").
  if (!m || duration === 'P' || duration.endsWith('T')) return null;
  const [, d, h, min] = m;
  return Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(min ?? 0);
}

export function isDuration(value: string): boolean {
  return durationMinutes(value) !== null;
}

/** The shortest duration for whole minutes, such as PT1H30M. */
export function minutesDuration(total: number): string {
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}`;
  if (total === 0) return 'PT0M';
  return `P${d ? `${d}D` : ''}${time ? `T${time}` : ''}`;
}

/** The given total time, else prep plus cook, else null. Inputs are valid durations. */
export function totalTime(t: {
  prepTime: string | null;
  cookTime: string | null;
  totalTime: string | null;
}): string | null {
  if (t.totalTime) return t.totalTime;
  const parts = [t.prepTime, t.cookTime].filter((x): x is string => x !== null);
  if (parts.length === 0) return null;
  return minutesDuration(parts.reduce((sum, p) => sum + (durationMinutes(p) ?? 0), 0));
}
