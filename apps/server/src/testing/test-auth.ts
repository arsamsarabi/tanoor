import type { Db } from '@tanoor/db';
import { type Auth, createAuth } from '@/auth';
import type { SocialProviderId, SocialProviders } from '@/auth/social';
import type { SendMail } from '@/email';
import type { SetupGate } from '@/instance/setup-code';

/** A setup gate that lets every first sign-up through, for tests that aren't about the gate. */
export const OPEN_SETUP_GATE: SetupGate = { current: () => '0000', check: () => true, locked: () => false };

/** Better Auth for tests: a fixed secret, localhost, no rate limits, an open gate unless given. */
export const testAuth = (
  db: Db,
  opts: {
    setupGate?: SetupGate;
    sendMail?: SendMail;
    requireEmailVerification?: boolean;
    turnstileSecretKey?: string;
    passkeys?: boolean;
    socialProviders?: SocialProviders;
    socialProviderOverrides?: Partial<Record<SocialProviderId, object>>;
    rateLimit?: boolean;
    deleteFiles?: (keys: readonly string[]) => Promise<void>;
  } = {},
): Auth =>
  createAuth(db, {
    secret: 'x'.repeat(32),
    baseURL: 'http://localhost:3000',
    setupGate: opts.setupGate ?? OPEN_SETUP_GATE,
    rateLimit: opts.rateLimit ?? false,
    sendMail: opts.sendMail,
    requireEmailVerification: opts.requireEmailVerification,
    turnstileSecretKey: opts.turnstileSecretKey,
    passkeys: opts.passkeys,
    socialProviders: opts.socialProviders,
    socialProviderOverrides: opts.socialProviderOverrides,
    deleteFiles: opts.deleteFiles,
  });
