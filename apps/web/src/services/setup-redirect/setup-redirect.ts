import type { Schemas } from '@tanoor/api-client';

type PublicInstance = Schemas['PublicInstance'];

export interface SetupRedirectInput {
  readonly path: string;
  readonly instance: Pick<PublicInstance, 'needsSetup' | 'onboarded'>;
  /** Whether the visitor is signed in as the admin. */
  readonly isAdmin: boolean;
}

/** Where first-run setup sends a visitor, or null to stay put. */
export function setupRedirect({ path, instance, isAdmin }: SetupRedirectInput): '/setup' | '/' | null {
  // The styleguide is static, so it works on any instance, set up or not.
  if (path === '/styleguide') return null;
  const onSetup = path === '/setup';
  if (instance.needsSetup) return onSetup ? null : '/setup';
  if (!instance.onboarded && isAdmin) return onSetup ? null : '/setup';
  // Setup is over, or the visitor isn't the admin who has to finish it.
  return onSetup ? '/' : null;
}
