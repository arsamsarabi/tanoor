import { z } from '@hono/zod-openapi';
import { INSTANCE_NAME_MAX, MEASUREMENTS, PURPOSES, REGISTRATIONS } from '@tanoor/core/instance';

const Features = z.object({ subscriptions: z.boolean() }).strict().openapi('Features');

export const InstanceSettings = z
  .object({
    name: z.string(),
    purpose: z.enum(PURPOSES).nullable(),
    registration: z.enum(REGISTRATIONS),
    exploreSignedOut: z.boolean(),
    reportButton: z.boolean(),
    /** Follow cooks and share recipes with followers. */
    social: z.boolean(),
    /** What users who have not chosen a unit system see. */
    defaultMeasurement: z.enum(MEASUREMENTS),
    features: Features,
  })
  .openapi('InstanceSettings');

export const InstanceSettingsPatch = z
  .object({
    name: z.string().trim().min(1).max(INSTANCE_NAME_MAX),
    registration: z.enum(REGISTRATIONS),
    exploreSignedOut: z.boolean(),
    reportButton: z.boolean(),
    /** Follow cooks and share recipes with followers. */
    social: z.boolean(),
    defaultMeasurement: z.enum(MEASUREMENTS),
    features: Features,
  })
  .partial()
  .strict()
  .openapi('InstanceSettingsPatch');

export const Onboard = z
  .object({ name: z.string().trim().min(1).max(INSTANCE_NAME_MAX), purpose: z.enum(PURPOSES) })
  .strict()
  .openapi('Onboard');

export const PublicInstance = z
  .object({
    name: z.string(),
    /** No account exists yet: the first visitor sets the instance up. */
    needsSetup: z.boolean(),
    /** The admin has chosen a purpose. */
    onboarded: z.boolean(),
    registration: z.enum(REGISTRATIONS),
    exploreSignedOut: z.boolean(),
    reportButton: z.boolean(),
    /** Follow cooks and share recipes with followers. */
    social: z.boolean(),
    defaultMeasurement: z.enum(MEASUREMENTS),
    /** Email is set up, so "Forgot password?" works. */
    passwordReset: z.boolean(),
    /** New accounts confirm their email before signing in. */
    emailVerification: z.boolean(),
    features: Features,
    /** Set when sign-up needs a Cloudflare Turnstile check. */
    captchaSiteKey: z.string().nullable(),
    /** Passkeys are on: the sign-in page offers them and Settings lists them. */
    passkeys: z.boolean(),
    /** Providers people can sign in with besides email: `google`, `github`. Empty when none is set up. */
    socialProviders: z.array(z.string()),
    /** Whether views of shared recipes are counted, so the page knows to report them and to show the owner's count. */
    viewCounts: z.boolean(),
    /** The operator set an AI key: the import page offers "Import with AI". */
    aiImport: z.boolean(),
  })
  .openapi('PublicInstance');

export const Invite = z
  .object({
    id: z.string(),
    expiresAt: z.string().datetime(),
    usedAt: z.string().datetime().nullable(),
    /** Who used it; null while unused, or if that account was deleted since. */
    usedBy: z.object({ name: z.string() }).nullable(),
    createdAt: z.string().datetime(),
  })
  .openapi('Invite');

export const CreatedInvite = z.object({ invite: Invite, url: z.string().url() }).openapi('CreatedInvite');
