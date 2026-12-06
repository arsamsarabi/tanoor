import type { TFunction } from 'i18next';
import { AuthError } from '@/hooks';

/** The message to show for a failed auth call: the server's own, or a generic one. */
export function authErrorMessage(err: Error | null, t: TFunction): string | undefined {
  if (!err) return undefined;
  if (err instanceof AuthError && err.message) return err.message;
  return t('auth.errors.generic');
}
