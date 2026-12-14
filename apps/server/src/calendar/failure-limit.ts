// Copied from Homa under AGPL-3.0: see protocol/NOTICE.md.
// Counts failures per key (wrong app passwords): `blocked` once a key has `limit` failures inside
// `windowMs`, checked before trying, so a blocked caller can't keep guessing.
// shortcut: per-process memory; move to Postgres if Tanoor ever runs more than one API process.

const MAX_KEYS = 10_000;

/** Drops expired windows, then the oldest (Map keeps insertion order) until there's room. */
function prune(hits: Map<string, { until: number }>, now: number): void {
  for (const [k, h] of hits) if (h.until <= now) hits.delete(k);
  for (const k of hits.keys()) {
    if (hits.size < MAX_KEYS) break;
    hits.delete(k);
  }
}

export function failureLimit(
  limit: number,
  windowMs: number,
): { blocked: (key: string, now?: number) => boolean; fail: (key: string, now?: number) => void } {
  const hits = new Map<string, { n: number; until: number }>();
  return {
    blocked: (key: string, now: number = Date.now()): boolean => {
      const h = hits.get(key);
      return !!h && h.until > now && h.n >= limit;
    },
    fail: (key: string, now: number = Date.now()): void => {
      const h = hits.get(key);
      if (h && h.until > now) h.n += 1;
      else {
        if (hits.size >= MAX_KEYS) prune(hits, now);
        hits.set(key, { n: 1, until: now + windowMs });
      }
    },
  };
}
