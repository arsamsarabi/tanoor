import type { TFunction } from 'i18next';

/** What the sign-in page says when a provider sign-in came back with `?error=<code>`. Unknown codes get the generic line. */
export function oauthErrorMessage(code: string | undefined, t: TFunction): string | undefined {
  if (!code) return undefined;
  return t([`auth.oauthErrors.${code}`, 'auth.oauthErrors.generic']);
}
