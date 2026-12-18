// A fixed-window request limiter, in memory. Tanoor runs one API process, so no shared store is needed
// (shortcut: a second API process would each allow the full limit; move the counters to Postgres then).

export interface Limiter {
  /** Counts a request for `key`; false once it is over the limit for the current window. */
  allow: (key: string) => boolean;
  /** Like `allow`, and reports what is left of the window (for RateLimit-* headers). */
  hit: (key: string) => LimiterHit;
}

export interface LimiterHit {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Whole seconds until the window ends (at least 1). */
  resetSeconds: number;
}

/** `maxKeys` bounds memory: past it the oldest keys are dropped, which only ever lets a request through. */
export function createLimiter(opts: {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}): Limiter {
  const { limit, windowMs, maxKeys = 10_000, now = Date.now } = opts;
  const windows = new Map<string, { start: number; count: number }>();
  const hit = (key: string): LimiterHit => {
    const t = now();
    let w = windows.get(key);
    if (!w || t - w.start >= windowMs) {
      windows.delete(key);
      w = { start: t, count: 1 };
      windows.set(key, w);
      // Map keeps insertion order: the first key is the oldest window.
      if (windows.size > maxKeys) windows.delete(windows.keys().next().value as string);
    } else {
      w.count += 1;
    }
    return {
      allowed: w.count <= limit,
      limit,
      remaining: Math.max(0, limit - w.count),
      resetSeconds: Math.max(1, Math.ceil((w.start + windowMs - t) / 1000)),
    };
  };
  return { allow: (key: string): boolean => hit(key).allowed, hit };
}
