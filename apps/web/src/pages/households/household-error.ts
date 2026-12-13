import type { TFunction } from 'i18next';
import type { ApiError } from '@/api';

/** Our own words for a refused household call. `invalid` and `conflict` say what a 400 and a 409 mean there. */
export function householdError(t: TFunction, error: ApiError, invalid?: string, conflict?: string): string {
  const key = { 400: invalid, 403: 'households.errors.notAllowed', 409: conflict, 429: 'households.errors.wait' }[
    error.status
  ];
  return t(key ?? 'households.saveError');
}
