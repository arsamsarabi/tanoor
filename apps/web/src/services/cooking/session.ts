// What a cook does in one sitting: ingredients ticked, the scale, and timers. Pure, so it is tested without React.
// Timers keep timestamps (`endsAt`), never a count that ticks: a sleeping or backgrounded tab then still reads right.

export const MAX_TIMERS = 8;
export const MAX_SERVINGS = 999;
const FACTOR_RANGE = { min: 0.5, max: 20 } as const;

export interface Timer {
  id: string;
  label: string;
  durationMs: number;
  /** Epoch ms when it rings; null while idle or paused. */
  endsAt: number | null;
  /** What is left while idle or paused. */
  remainingMs: number;
}
export type TimerStatus = 'idle' | 'running' | 'paused' | 'done';

export interface CookingSession {
  version: 1;
  checked: string[];
  factor: number;
  timers: Timer[];
}

export const emptySession = (): CookingSession => ({ version: 1, checked: [], factor: 1, timers: [] });

export type SessionAction =
  | { type: 'toggleChecked'; id: string }
  | { type: 'setFactor'; factor: number }
  | { type: 'addTimer'; id: string; label: string; durationMs: number; now: number }
  | { type: 'pauseTimer'; id: string; now: number }
  | { type: 'resumeTimer'; id: string; now: number }
  | { type: 'resetTimer'; id: string }
  | { type: 'removeTimer'; id: string };

const withTimer = (s: CookingSession, id: string, f: (t: Timer) => Timer): CookingSession => ({
  ...s,
  timers: s.timers.map((t) => (t.id === id ? f(t) : t)),
});

export function sessionReducer(s: CookingSession, a: SessionAction): CookingSession {
  switch (a.type) {
    case 'toggleChecked':
      return { ...s, checked: s.checked.includes(a.id) ? s.checked.filter((x) => x !== a.id) : [...s.checked, a.id] };
    case 'setFactor':
      return Number.isFinite(a.factor) && a.factor > 0 ? { ...s, factor: a.factor } : s;
    case 'addTimer':
      if (s.timers.length >= MAX_TIMERS || a.durationMs <= 0 || s.timers.some((t) => t.id === a.id)) return s;
      return {
        ...s,
        timers: [
          ...s.timers,
          {
            id: a.id,
            label: a.label,
            durationMs: a.durationMs,
            endsAt: a.now + a.durationMs,
            remainingMs: a.durationMs,
          },
        ],
      };
    case 'pauseTimer':
      return withTimer(s, a.id, (t) =>
        t.endsAt === null ? t : { ...t, endsAt: null, remainingMs: Math.max(0, t.endsAt - a.now) },
      );
    case 'resumeTimer':
      return withTimer(s, a.id, (t) =>
        t.endsAt !== null || t.remainingMs <= 0 ? t : { ...t, endsAt: a.now + t.remainingMs },
      );
    case 'resetTimer':
      return withTimer(s, a.id, (t) => ({ ...t, endsAt: null, remainingMs: t.durationMs }));
    case 'removeTimer':
      return { ...s, timers: s.timers.filter((t) => t.id !== a.id) };
  }
}

/** Milliseconds left, from the clock `now`; never negative. */
export const remainingMs = (t: Timer, now: number): number =>
  t.endsAt === null ? t.remainingMs : Math.max(0, t.endsAt - now);

export function timerStatus(t: Timer, now: number): TimerStatus {
  if (t.endsAt !== null) return t.endsAt <= now ? 'done' : 'running';
  return t.remainingMs >= t.durationMs ? 'idle' : 'paused';
}

/** Scale is shown as servings when the recipe states a yield, else as a multiplier. */
export function servingsOf(factor: number, yieldValue: number | null): number | null {
  return yieldValue === null ? null : Math.max(1, Math.round(factor * yieldValue));
}

/** The factor after pressing + (1) or − (-1). Whole servings with a yield; steps of one half without. */
export function steppedFactor(factor: number, yieldValue: number | null, direction: 1 | -1): number {
  if (yieldValue === null || yieldValue <= 0) {
    const next = Math.round((factor + direction * 0.5) * 2) / 2;
    return Math.min(FACTOR_RANGE.max, Math.max(FACTOR_RANGE.min, next));
  }
  const servings = Math.min(MAX_SERVINGS, Math.max(1, (servingsOf(factor, yieldValue) ?? 1) + direction));
  return servings / yieldValue;
}

/** A stored session; anything missing, corrupt or from another version gives an empty one, and bad timers are dropped. */
export function parseSession(raw: string | null): CookingSession {
  try {
    const v: unknown = JSON.parse(raw ?? 'null');
    if (typeof v !== 'object' || v === null) return emptySession();
    const o = v as Record<string, unknown>;
    const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((i) => typeof i === 'string');
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
    const timer = (x: unknown): x is Timer => {
      const t = x as Record<string, unknown> | null;
      return (
        typeof t === 'object' &&
        t !== null &&
        typeof t.id === 'string' &&
        typeof t.label === 'string' &&
        num(t.durationMs) &&
        t.durationMs > 0 &&
        (t.endsAt === null || num(t.endsAt)) &&
        num(t.remainingMs) &&
        t.remainingMs <= t.durationMs
      );
    };
    const factor = o.factor;
    if (o.version !== 1 || !strings(o.checked) || !Array.isArray(o.timers)) return emptySession();
    if (typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 0) return emptySession();
    const seen = new Set<string>();
    const timers = o.timers.filter(timer).filter((t) => !seen.has(t.id) && seen.add(t.id));
    return { version: 1, checked: [...new Set(o.checked)], factor, timers: timers.slice(0, MAX_TIMERS) };
  } catch {
    return emptySession();
  }
}
