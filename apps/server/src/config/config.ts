// Server settings from the environment, validated once at start. Every problem is listed at once.
import { z } from 'zod';

// Compose passes an unset variable through as '', which counts as unset.
const blankIsUnset = (v: unknown): unknown => (v === '' ? undefined : v);
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const Env = z
  .object({
    DATABASE_URL: z.url(),
    PORT: z.preprocess(blankIsUnset, z.coerce.number().int().min(1).max(65535).default(3000)),
    // The built web app to serve, relative to the working directory. Unset in development (Vite serves it).
    TANOOR_WEB_DIR: z.string().min(1).optional(),
    // Signs sessions and email links. openssl rand -hex 32
    BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
    // Where people open Tanoor, such as https://recipes.example.com: email links and trusted origins.
    TANOOR_URL: z.url(),
    // smtp://user:pass@host:587 (STARTTLS) or smtps://user:pass@host:465, with TANOOR_MAIL_FROM.
    TANOOR_SMTP_URL: z.preprocess(
      blankIsUnset,
      z
        .string()
        .regex(/^smtps?:\/\//, 'TANOOR_SMTP_URL must start with smtp:// or smtps://')
        .optional(),
    ),
    // The sender, such as `Tanoor <tanoor@example.com>`.
    TANOOR_MAIL_FROM: z.preprocess(blankIsUnset, z.string().min(1).optional()),
    // New accounts confirm their email before signing in. Defaults to true with email, false without.
    TANOOR_REQUIRE_EMAIL_VERIFICATION: z.preprocess(blankIsUnset, bool.optional()),
    // Behind your own reverse proxy: take the client address from X-Forwarded-For (for rate limits).
    TANOOR_TRUSTED_PROXY: z.preprocess(blankIsUnset, bool.default(false)),
    // Pins the first-run setup code. For automated tests only; leave unset in production.
    TANOOR_SETUP_CODE: z.preprocess(
      blankIsUnset,
      z
        .string()
        .regex(/^\d{4}$/)
        .optional(),
    ),
  })
  .refine((env) => !env.TANOOR_SMTP_URL === !env.TANOOR_MAIL_FROM, {
    message: 'set both TANOOR_SMTP_URL and TANOOR_MAIL_FROM, or neither',
    path: ['TANOOR_MAIL_FROM'],
  })
  .refine((env) => !(env.TANOOR_REQUIRE_EMAIL_VERIFICATION && !env.TANOOR_SMTP_URL), {
    message: 'TANOOR_REQUIRE_EMAIL_VERIFICATION=true needs email: set TANOOR_SMTP_URL and TANOOR_MAIL_FROM',
    path: ['TANOOR_REQUIRE_EMAIL_VERIFICATION'],
  })
  .transform((env) => ({
    ...env,
    smtp: env.TANOOR_SMTP_URL && env.TANOOR_MAIL_FROM ? { url: env.TANOOR_SMTP_URL, from: env.TANOOR_MAIL_FROM } : null,
    requireEmailVerification: env.TANOOR_REQUIRE_EMAIL_VERIFICATION ?? Boolean(env.TANOOR_SMTP_URL),
    trustedProxy: env.TANOOR_TRUSTED_PROXY,
  }));

export type Config = z.infer<typeof Env>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const result = Env.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
}
