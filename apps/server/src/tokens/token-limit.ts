// Per-token request limits: a fixed minute window and a fixed UTC day window, counted in Postgres with one
// statement per request, so the counts survive a restart and hold with more than one API process.
import { log } from '@tanoor/core/log';
import type { ApiTokenWindowKind } from '@tanoor/core/tokens';
import { type Db, repo } from '@tanoor/db';

export const DEFAULT_MINUTE_LIMIT = 120;
export const DEFAULT_DAY_LIMIT = 5_000;
const LENGTH: Record<ApiTokenWindowKind, number> = { minute: 60_000, day: 86_400_000 };
const SWEEP_EVERY_MS = 3_600_000;
/** Counters older than this can no longer limit anything; days are kept longer for a later usage view. */
const KEEP_MINUTES_MS = 2 * 86_400_000;
const KEEP_DAYS_MS = 35 * 86_400_000;

export interface TokenLimits {
  /** Requests per minute per token; 0 = unlimited. */
  readonly minute: number;
  /** Requests per UTC day per token; 0 = unlimited. */
  readonly day: number;
}

export interface TokenHit {
  readonly allowed: boolean;
  /** For the RateLimit-* headers: the window with the least left. */
  readonly limit: number;
  readonly remaining: number;
  /** Whole seconds until that window ends (at least 1); for a refusal, until every full window has ended. */
  readonly resetSeconds: number;
}

export interface TokenLimiter {
  /** Counts a request for the token. Returns null when no limit applies or the count could not be made (fails open). */
  hit: (tokenId: string) => Promise<TokenHit | null>;
}

export function tokenLimiter(db: Db, limits: TokenLimits, now: () => number = Date.now): TokenLimiter {
  let warned = false;
  let swept = 0;
  const sweep = (t: number): void => {
    if (t - swept < SWEEP_EVERY_MS) return;
    swept = t;
    repo.sweepTokenWindows(db, new Date(t - KEEP_MINUTES_MS), new Date(t - KEEP_DAYS_MS)).catch((err: unknown) => {
      log.warn('token counters sweep failed', { error: String(err) });
    });
  };
  const size: Record<ApiTokenWindowKind, number> = limits;
  return {
    hit: async (tokenId: string): Promise<TokenHit | null> => {
      const t = now();
      const kinds = (['minute', 'day'] as const).filter((k) => size[k] > 0);
      if (kinds.length === 0) return null;
      let counts: repo.TokenWindowHit[];
      try {
        counts = await repo.hitTokenWindows(
          db,
          tokenId,
          kinds.map((kind) => ({ kind, start: new Date(Math.floor(t / LENGTH[kind]) * LENGTH[kind]) })),
        );
        sweep(t);
      } catch (err) {
        // Never fail a request because the counters broke.
        if (!warned) {
          warned = true;
          log.warn('token rate limit skipped: could not count', { error: String(err) });
        }
        return null;
      }
      const windows = counts.map((w) => ({
        limit: size[w.kind],
        remaining: Math.max(0, size[w.kind] - w.count),
        over: w.count > size[w.kind],
        resetSeconds: Math.max(1, Math.ceil((w.windowStart.getTime() + LENGTH[w.kind] - t) / 1000)),
      }));
      const over = windows.filter((w) => w.over);
      if (over.length > 0) {
        const first = over[0];
        return {
          allowed: false,
          limit: first?.limit ?? 0,
          remaining: 0,
          resetSeconds: Math.max(...over.map((w) => w.resetSeconds)),
        };
      }
      const tightest = windows.reduce((a, b) => (b.remaining < a.remaining ? b : a));
      return {
        allowed: true,
        limit: tightest.limit,
        remaining: tightest.remaining,
        resetSeconds: tightest.resetSeconds,
      };
    },
  };
}
