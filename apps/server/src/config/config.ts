// Server settings from the environment, validated once at start. Every problem is listed at once.
import { z } from 'zod';
import type { SocialProviders } from '@/auth/social';

// Compose passes an unset variable through as '', which counts as unset.
const blankIsUnset = (v: unknown): unknown => (v === '' ? undefined : v);
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const Env = z
  .object({
    DATABASE_URL: z.url(),
    PORT: z.preprocess(blankIsUnset, z.coerce.number().int().min(1).max(65535).default(3000)),
    // Where photos are stored (a volume in Compose). Back it up with the database.
    TANOOR_MEDIA_DIR: z.preprocess(blankIsUnset, z.string().min(1).default('/data/media')),
    // The built web app to serve, relative to the working directory. Unset in development (Vite serves it).
    TANOOR_WEB_DIR: z.preprocess(blankIsUnset, z.string().min(1).optional()),
    // Signs sessions and email links. openssl rand -hex 32
    BETTER_AUTH_SECRET: z.string().trim().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
    // Where people open Tanoor, such as https://recipes.example.com: email links and trusted origins.
    TANOOR_URL: z.url({ protocol: /^https?$/ }),
    // With TANOOR_MAIL_FROM. Plain smtp://host:587 upgrades to TLS only if the server offers it; use
    // smtp://user:pass@host:587?requireTLS=true to insist on it (or smtps://user:pass@host:465).
    TANOOR_SMTP_URL: z.preprocess(
      blankIsUnset,
      z
        .string()
        .regex(/^smtps?:\/\/[^/\s]+/, 'TANOOR_SMTP_URL must start with smtp:// or smtps:// and name a host')
        .optional(),
    ),
    // The sender, such as `Tanoor <tanoor@example.com>`.
    TANOOR_MAIL_FROM: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    // New accounts confirm their email before signing in. Defaults to true with email, false without.
    TANOOR_REQUIRE_EMAIL_VERIFICATION: z.preprocess(blankIsUnset, bool.optional()),
    // Cloudflare Turnstile check on sign-up. Set both, or neither.
    TANOOR_TURNSTILE_SITE_KEY: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    TANOOR_TURNSTILE_SECRET_KEY: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    // Behind your own reverse proxy: take the client address from X-Forwarded-For (for rate limits).
    TANOOR_TRUSTED_PROXY: z.preprocess(blankIsUnset, bool.default(false)),
    // Count how often shared recipes are read, shown to their owners. Nothing leaves this server; `false` stops counting.
    TANOOR_VIEW_COUNTS: z.preprocess(blankIsUnset, bool.default(true)),
    // Soft limits warn the admin; they never block anything. 0 switches a meter off.
    TANOOR_SOFT_LIMIT_USERS: z.preprocess(blankIsUnset, z.coerce.number().int().min(0).max(1_000_000).default(100)),
    TANOOR_SOFT_LIMIT_STORAGE_GB: z.preprocess(blankIsUnset, z.coerce.number().min(0).max(1_000_000).default(10)),
    // Baseline request limits per minute on /api: signed-in sessions and signed-out addresses. 0 switches one off.
    TANOOR_RATE_LIMIT_USER: z.preprocess(blankIsUnset, z.coerce.number().int().min(0).max(1_000_000).default(600)),
    TANOOR_RATE_LIMIT_ANON: z.preprocess(blankIsUnset, z.coerce.number().int().min(0).max(1_000_000).default(120)),
    // API tokens: `false` turns them off (none can be made, bearer headers are ignored). Per-token limits per
    // minute and per UTC day (0 switches one off), and the longest a token may live, in days.
    TANOOR_API_TOKENS: z.preprocess(blankIsUnset, bool.default(true)),
    // The MCP endpoint (/api/mcp); needs API tokens on as well. `false` answers 404 there.
    TANOOR_MCP: z.preprocess(blankIsUnset, bool.default(true)),
    TANOOR_TOKEN_RATE_LIMIT_MINUTE: z.preprocess(
      blankIsUnset,
      z.coerce.number().int().min(0).max(1_000_000).default(120),
    ),
    TANOOR_TOKEN_RATE_LIMIT_DAY: z.preprocess(
      blankIsUnset,
      z.coerce.number().int().min(0).max(100_000_000).default(5000),
    ),
    TANOOR_TOKEN_MAX_DAYS: z.preprocess(blankIsUnset, z.coerce.number().int().min(1).max(3650).default(365)),
    // Passkey sign-in (needs HTTPS, or localhost, and a TANOOR_URL that matches the address people use). `false` hides it and answers 404.
    TANOOR_PASSKEYS: z.preprocess(blankIsUnset, bool.default(true)),
    // Sign in with Google or GitHub: each needs both its id and its secret, or neither. Redirect URI to register:
    // TANOOR_URL/api/auth/callback/google and TANOOR_URL/api/auth/callback/github.
    TANOOR_OAUTH_GOOGLE_CLIENT_ID: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    TANOOR_OAUTH_GOOGLE_CLIENT_SECRET: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    TANOOR_OAUTH_GITHUB_CLIENT_ID: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    TANOOR_OAUTH_GITHUB_CLIENT_SECRET: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    // Pins the first-run setup code. For automated tests only; leave unset in production.
    // AI-assisted import: off until the operator sets a key (Anthropic API). The model, the API address
    // (for a gateway) and the daily caps (0 switches one off) are optional.
    TANOOR_AI_API_KEY: z.preprocess(blankIsUnset, z.string().trim().min(1).optional()),
    TANOOR_AI_MODEL: z.preprocess(blankIsUnset, z.string().trim().min(1).default('claude-sonnet-5-5')),
    TANOOR_AI_BASE_URL: z.preprocess(
      blankIsUnset,
      z.url({ protocol: /^https?$/ }).default('https://api.anthropic.com'),
    ),
    TANOOR_AI_USER_DAILY_LIMIT: z.preprocess(blankIsUnset, z.coerce.number().int().min(0).max(100_000).default(20)),
    TANOOR_AI_DAILY_LIMIT: z.preprocess(blankIsUnset, z.coerce.number().int().min(0).max(10_000_000).default(500)),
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
  .refine((env) => !env.TANOOR_TURNSTILE_SITE_KEY === !env.TANOOR_TURNSTILE_SECRET_KEY, {
    message: 'set both TANOOR_TURNSTILE_SITE_KEY and TANOOR_TURNSTILE_SECRET_KEY, or neither',
    path: ['TANOOR_TURNSTILE_SECRET_KEY'],
  })
  .refine((env) => !env.TANOOR_OAUTH_GOOGLE_CLIENT_ID === !env.TANOOR_OAUTH_GOOGLE_CLIENT_SECRET, {
    message: 'set both TANOOR_OAUTH_GOOGLE_CLIENT_ID and TANOOR_OAUTH_GOOGLE_CLIENT_SECRET, or neither',
    path: ['TANOOR_OAUTH_GOOGLE_CLIENT_SECRET'],
  })
  .refine((env) => !env.TANOOR_OAUTH_GITHUB_CLIENT_ID === !env.TANOOR_OAUTH_GITHUB_CLIENT_SECRET, {
    message: 'set both TANOOR_OAUTH_GITHUB_CLIENT_ID and TANOOR_OAUTH_GITHUB_CLIENT_SECRET, or neither',
    path: ['TANOOR_OAUTH_GITHUB_CLIENT_SECRET'],
  })
  .transform((env) => ({
    ...env,
    turnstile:
      env.TANOOR_TURNSTILE_SITE_KEY && env.TANOOR_TURNSTILE_SECRET_KEY
        ? { siteKey: env.TANOOR_TURNSTILE_SITE_KEY, secretKey: env.TANOOR_TURNSTILE_SECRET_KEY }
        : null,
    smtp: env.TANOOR_SMTP_URL && env.TANOOR_MAIL_FROM ? { url: env.TANOOR_SMTP_URL, from: env.TANOOR_MAIL_FROM } : null,
    requireEmailVerification: env.TANOOR_REQUIRE_EMAIL_VERIFICATION ?? Boolean(env.TANOOR_SMTP_URL),
    trustedProxy: env.TANOOR_TRUSTED_PROXY,
    viewCounts: env.TANOOR_VIEW_COUNTS,
    rateLimit: { user: env.TANOOR_RATE_LIMIT_USER, anon: env.TANOOR_RATE_LIMIT_ANON },
    // Only the providers that are fully set up.
    oauth: {
      ...(env.TANOOR_OAUTH_GOOGLE_CLIENT_ID &&
        env.TANOOR_OAUTH_GOOGLE_CLIENT_SECRET && {
          google: { clientId: env.TANOOR_OAUTH_GOOGLE_CLIENT_ID, clientSecret: env.TANOOR_OAUTH_GOOGLE_CLIENT_SECRET },
        }),
      ...(env.TANOOR_OAUTH_GITHUB_CLIENT_ID &&
        env.TANOOR_OAUTH_GITHUB_CLIENT_SECRET && {
          github: { clientId: env.TANOOR_OAUTH_GITHUB_CLIENT_ID, clientSecret: env.TANOOR_OAUTH_GITHUB_CLIENT_SECRET },
        }),
    } as SocialProviders,
    // Null without a key: the feature is off and hidden.
    ai: env.TANOOR_AI_API_KEY
      ? {
          apiKey: env.TANOOR_AI_API_KEY,
          model: env.TANOOR_AI_MODEL,
          baseUrl: env.TANOOR_AI_BASE_URL.replace(/\/+$/, ''),
          userDaily: env.TANOOR_AI_USER_DAILY_LIMIT,
          daily: env.TANOOR_AI_DAILY_LIMIT,
        }
      : null,
    mcp: env.TANOOR_MCP,
    passkeys: env.TANOOR_PASSKEYS,
    apiTokens: {
      enabled: env.TANOOR_API_TOKENS,
      maxDays: env.TANOOR_TOKEN_MAX_DAYS,
      limits: { minute: env.TANOOR_TOKEN_RATE_LIMIT_MINUTE, day: env.TANOOR_TOKEN_RATE_LIMIT_DAY },
    },
    softLimits: {
      users: env.TANOOR_SOFT_LIMIT_USERS,
      storageBytes: Math.round(env.TANOOR_SOFT_LIMIT_STORAGE_GB * 1024 ** 3),
    },
  }));

export type Config = z.infer<typeof Env>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const result = Env.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
}
