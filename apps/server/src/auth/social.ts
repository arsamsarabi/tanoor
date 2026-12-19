// Sign in with Google or GitHub. Accounts stay Tanoor's own: a provider only proves who someone is, and
// everything else (handle, profile, households, invites, registration policy) goes through the same
// sign-up path as an email account.

/** The providers Tanoor offers, in the order the buttons appear. */
export const SOCIAL_PROVIDERS = ['google', 'github'] as const;
export type SocialProviderId = (typeof SOCIAL_PROVIDERS)[number];

export interface SocialCredentials {
  clientId: string;
  clientSecret: string;
}
/** Only the providers whose id and secret are both set. */
export type SocialProviders = Partial<Record<SocialProviderId, SocialCredentials>>;

export const OAUTH_EMAIL_UNVERIFIED =
  "That sign-in provider hasn't confirmed your email address, so Tanoor can't use it. Confirm it there and try again, or sign up with an email and password.";
export const OAUTH_FIRST_ACCOUNT =
  'Create the first account with an email, a password and the setup code from the server log. You can add Google or GitHub afterwards.';

/** The enabled providers, in button order. */
export const enabledProviders = (providers: SocialProviders): SocialProviderId[] =>
  SOCIAL_PROVIDERS.filter((id: SocialProviderId) => Boolean(providers[id]));
