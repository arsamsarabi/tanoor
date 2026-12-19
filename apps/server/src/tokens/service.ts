// Making, listing and revoking a person's API tokens. Every call is for the signed-in user only.
import type { z } from '@hono/zod-openapi';
import { ConflictError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type ApiTokenScope, GRANTABLE_SCOPES, MAX_LIVE_TOKENS } from '@tanoor/core/tokens';
import { type Db, repo } from '@tanoor/db';
import type { ApiToken, ApiTokens, CreatedApiToken, NewApiToken } from './schemas';
import { displayPrefix, hashTokenSecret, newTokenSecret } from './secrets';

export const TOKENS_OFF = 'API tokens are turned off on this Tanoor.';
export const TOO_MANY_TOKENS = `You already have ${MAX_LIVE_TOKENS} live tokens. Revoke one first.`;
const DAY_MS = 24 * 60 * 60_000;
/** A client's clock may run a little ahead of ours when it asks for the longest life. */
const CLOCK_SLACK_MS = 60 * 60_000;
/** A token that is not given an expiry lives a year, or the operator's maximum when that is shorter. */
const DEFAULT_DAYS = 365;

export interface TokenSettings {
  readonly enabled: boolean;
  /** TANOOR_TOKEN_MAX_DAYS. */
  readonly maxDays: number;
}

const view = (r: repo.ApiTokenRow): z.infer<typeof ApiToken> => ({
  id: r.id,
  name: r.name,
  prefix: r.prefix,
  scopes: r.scopes,
  dateCreated: r.dateCreated.toISOString(),
  lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
  expiresAt: r.expiresAt?.toISOString() ?? null,
  revokedAt: r.revokedAt?.toISOString() ?? null,
});

export async function listTokens(db: Db, settings: TokenSettings, userId: string): Promise<z.infer<typeof ApiTokens>> {
  return {
    enabled: settings.enabled,
    grantableScopes: [...GRANTABLE_SCOPES],
    maxDays: settings.maxDays,
    maxLive: MAX_LIVE_TOKENS,
    tokens: (await repo.listApiTokens(db, userId)).map(view),
  };
}

export async function createToken(
  db: Db,
  settings: TokenSettings,
  userId: string,
  input: z.infer<typeof NewApiToken>,
  now: Date = new Date(),
): Promise<z.infer<typeof CreatedApiToken>> {
  if (!settings.enabled) throw new NotFoundError(TOKENS_OFF);
  const scopes = [...new Set(input.scopes)];
  const refused = scopes.find((s: ApiTokenScope) => !GRANTABLE_SCOPES.includes(s));
  if (refused) throw new ValidationError(`The ${refused} scope cannot be given to a token yet.`);
  const longest = now.getTime() + settings.maxDays * DAY_MS;
  const expiresAt = input.expiresAt
    ? new Date(input.expiresAt)
    : new Date(Math.min(now.getTime() + DEFAULT_DAYS * DAY_MS, longest));
  if (expiresAt.getTime() <= now.getTime()) throw new ValidationError('The expiry must be in the future.');
  if (expiresAt.getTime() > longest + CLOCK_SLACK_MS) {
    throw new ValidationError(`A token can live at most ${settings.maxDays} days.`);
  }
  const secret = newTokenSecret();
  const made = await repo.insertApiToken(
    db,
    {
      id: crypto.randomUUID(),
      ownerUserId: userId,
      name: input.name,
      prefix: displayPrefix(secret),
      secretHash: hashTokenSecret(secret),
      scopes,
      expiresAt,
    },
    now,
  );
  if (!made) throw new ConflictError(TOO_MANY_TOKENS);
  return { token: view(made), secret };
}

export async function revokeToken(db: Db, userId: string, id: string): Promise<void> {
  if (!(await repo.revokeApiToken(db, userId, id, new Date()))) throw new NotFoundError('Not found');
}
