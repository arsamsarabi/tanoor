// Soft limits warn the admin before the instance outgrows its box; nothing is ever refused because of one.
export type LimitLevel = 'ok' | 'near' | 'over';

/** `near` from 80 % of the limit, `over` at 100 % and beyond. A limit of 0 switches the meter off. */
export function softLimitLevel(used: number, limit: number): LimitLevel {
  if (limit <= 0) return 'ok';
  if (used >= limit) return 'over';
  return used >= limit * 0.8 ? 'near' : 'ok';
}
