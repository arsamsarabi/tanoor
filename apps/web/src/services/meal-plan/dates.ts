// Calendar arithmetic on ISO dates (`2027-01-04`), done in UTC so a clock change can't skip or repeat a day.
const at = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date): string => d.toISOString().slice(0, 10);

/** The cook's own today, not UTC's. */
export function todayIso(now: Date = new Date()): string {
  return isoOf(new Date(now.getTime() - now.getTimezoneOffset() * 60_000));
}

export function addDays(iso: string, days: number): string {
  const d = at(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return isoOf(d);
}

/** The first of the month `months` away. */
export function addMonths(iso: string, months: number): string {
  const d = at(iso);
  return isoOf(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
}

/** Weeks start on Monday. */
const mondayOf = (iso: string): string => addDays(iso, -((at(iso).getUTCDay() + 6) % 7));

export function weekDays(iso: string): string[] {
  const monday = mondayOf(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Every day of the whole weeks that cover the month: 28, 35 or 42 of them. */
export function monthDays(iso: string): string[] {
  const first = addMonths(iso, 0);
  const last = addDays(addMonths(iso, 1), -1);
  const days: string[] = [];
  for (let d = mondayOf(first); d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  return days;
}

export function formatDay(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(at(iso));
}

/** "4 – 10 Jan 2027", saying the month or year twice only when the ends differ. */
export function rangeLabel(first: string, last: string): string {
  const from = formatDay(first, {
    day: 'numeric',
    ...(first.slice(0, 7) === last.slice(0, 7) ? {} : { month: 'short' }),
    ...(first.slice(0, 4) === last.slice(0, 4) ? {} : { year: 'numeric' }),
  });
  return `${from} – ${formatDay(last, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
