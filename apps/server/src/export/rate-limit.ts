// A tiny in-memory limiter: at most `max` calls per key in a sliding minute. Enough for one process.
export function createLimiter(max: number, windowMs = 60_000): (key: string, now?: number) => boolean {
  const hits = new Map<string, number[]>();
  return (key: string, now: number = Date.now()): boolean => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    hits.set(key, [...recent, now]);
    return true;
  };
}
