// Times written in a step ("simmer for 10-12 minutes") so cooking mode can offer a timer. Extension: schema.org
// HowToStep has no timer term; the text itself is never changed.
import { parseQuantity } from './quantities';

export interface StepDuration {
  /** The matched text, such as "10-12 minutes". */
  text: string;
  /** Seconds to time; a range gives its shorter end. */
  seconds: number;
}

// A mixed or bare fraction, a decimal (a comma counts only with one or two digits after it, so "1,000" is no decimal), or glyphs.
const NUMBER: string = String.raw`\d+\s\d\/\d|\d\/\d|\d+(?:[.,]\d{1,2})?(?!\d)|\d*\s?[½⅓⅔¼¾⅛]`;
const UNIT: string = '(hours?|hrs?|h|minutes?|mins?|min|seconds?|secs?|sec)';
const PATTERN = new RegExp(
  String.raw`(?<![\w./,])(${NUMBER})(?:(?:\s?[-–]\s?|\s+to\s+)(${NUMBER}))?\s?${UNIT}(?![a-z])`,
  'giu',
);

const SECONDS_PER = (unit: string): number => (unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1);

/** Every duration in the text, in order. "an hour", dates and temperatures are not matched. */
export function findStepDurations(text: string): StepDuration[] {
  const found: StepDuration[] = [];
  for (const m of text.matchAll(PATTERN)) {
    const [whole, low, , unit] = m;
    const q = parseQuantity((low ?? '').replace(',', '.').trim());
    if (!q || !unit) continue;
    const seconds = Math.round(q.value * SECONDS_PER(unit.toLowerCase()));
    if (seconds > 0) found.push({ text: whole, seconds });
  }
  return found;
}
