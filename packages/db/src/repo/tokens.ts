// API tokens: the rows, the live-token cap and the per-window request counters. Whether a token may do
// something is the server's to decide (apps/server/src/tokens).
import { type ApiTokenScope, type ApiTokenWindowKind, MAX_LIVE_TOKENS } from '@tanoor/core/tokens';
import { and, asc, eq, gt, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { Db, Executor } from '../client';
import { apiTokens, users } from '../schema';

export interface ApiTokenRow {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiTokenScope[];
  dateCreated: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

// biome-ignore lint/nursery/useExplicitType: the inferred column types are the point.
const listed = {
  id: apiTokens.id,
  name: apiTokens.name,
  prefix: apiTokens.prefix,
  scopes: apiTokens.scopes,
  dateCreated: apiTokens.dateCreated,
  lastUsedAt: apiTokens.lastUsedAt,
  expiresAt: apiTokens.expiresAt,
  revokedAt: apiTokens.revokedAt,
};

const live = (now: Date): SQL | undefined =>
  and(isNull(apiTokens.revokedAt), or(isNull(apiTokens.expiresAt), gt(apiTokens.expiresAt, now)));

/** Newest first; revoked and expired tokens stay listed so a person sees what happened to them. Never the hash. */
export const listApiTokens = (db: Executor, ownerUserId: string): Promise<ApiTokenRow[]> =>
  db
    .select(listed)
    .from(apiTokens)
    .where(eq(apiTokens.ownerUserId, ownerUserId))
    .orderBy(sql`${apiTokens.dateCreated} desc`, asc(apiTokens.id));

/** Adds a token unless the owner already holds MAX_LIVE_TOKENS live ones; the row, or null at the cap. */
export function insertApiToken(
  db: Db,
  row: {
    id: string;
    ownerUserId: string;
    name: string;
    prefix: string;
    secretHash: string;
    scopes: ApiTokenScope[];
    expiresAt: Date | null;
  },
  now: Date,
): Promise<ApiTokenRow | null> {
  return db.transaction(async (tx) => {
    // One request at a time per owner until the transaction ends, so the cap holds.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`api_tokens:${row.ownerUserId}`}))`);
    const held = await tx.$count(apiTokens, and(eq(apiTokens.ownerUserId, row.ownerUserId), live(now)));
    if (held >= MAX_LIVE_TOKENS) return null;
    const [made] = await tx.insert(apiTokens).values(row).returning(listed);
    return made ?? null;
  });
}

/** True when the owner's live token existed and is now revoked (revoking twice is a miss, not a change). */
export async function revokeApiToken(db: Executor, ownerUserId: string, id: string, now: Date): Promise<boolean> {
  const done = await db
    .update(apiTokens)
    .set({ revokedAt: now })
    .where(and(eq(apiTokens.id, id), eq(apiTokens.ownerUserId, ownerUserId), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id });
  return done.length > 0;
}

export interface ApiTokenAccount {
  id: string;
  ownerUserId: string;
  scopes: ApiTokenScope[];
  secretHash: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  emailVerified: boolean;
  banned: boolean;
  banExpires: Date | null;
}

/** The token with this secret hash and the account it belongs to; the caller checks revoked, expired and banned. */
export async function findApiTokenByHash(db: Executor, secretHash: string): Promise<ApiTokenAccount | undefined> {
  const [row] = await db
    .select({
      id: apiTokens.id,
      ownerUserId: apiTokens.ownerUserId,
      scopes: apiTokens.scopes,
      secretHash: apiTokens.secretHash,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
      lastUsedAt: apiTokens.lastUsedAt,
      emailVerified: users.emailVerified,
      banned: users.banned,
      banExpires: users.banExpires,
    })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.ownerUserId))
    .where(eq(apiTokens.secretHash, secretHash));
  return row;
}

export async function markApiTokenUsed(db: Executor, id: string, at: Date): Promise<void> {
  await db.update(apiTokens).set({ lastUsedAt: at }).where(eq(apiTokens.id, id));
}

export interface TokenWindowHit {
  kind: ApiTokenWindowKind;
  windowStart: Date;
  count: number;
}

/** Counts one request in both of the token's windows with a single atomic statement; returns the new counts. */
export async function hitTokenWindows(
  db: Executor,
  tokenId: string,
  windows: readonly { kind: ApiTokenWindowKind; start: Date }[],
): Promise<TokenWindowHit[]> {
  const values = sql.join(
    windows.map((w) => sql`(${tokenId}::uuid, ${w.kind}, ${w.start.toISOString()}::timestamptz, 1)`),
    sql`, `,
  );
  const res = await db.execute<{ window_kind: ApiTokenWindowKind; window_start: Date; count: string | number }>(sql`
    insert into api_token_usage (token_id, window_kind, window_start, count)
    values ${values}
    on conflict (token_id, window_kind, window_start) do update set count = api_token_usage.count + 1
    returning window_kind, window_start, count`);
  return res.rows.map((r) => ({ kind: r.window_kind, windowStart: new Date(r.window_start), count: Number(r.count) }));
}

/** Deletes counters of windows that can no longer matter: minutes older than `minutesBefore`, days older than `daysBefore`. */
export async function sweepTokenWindows(db: Executor, minutesBefore: Date, daysBefore: Date): Promise<void> {
  await db.execute(sql`
    delete from api_token_usage
    where (window_kind = 'minute' and window_start < ${minutesBefore.toISOString()}::timestamptz)
       or (window_kind = 'day' and window_start < ${daysBefore.toISOString()}::timestamptz)`);
}

export interface AdminApiTokenRow extends ApiTokenRow {
  ownerName: string;
  ownerHandle: string | null;
  requestsToday: number;
  requestsThisMinute: number;
}

export interface AdminTokenPage {
  total: number;
  items: AdminApiTokenRow[];
}

/**
 * Every token on the instance with its owner and today's and this minute's request counts (from the windows
 * that start at `dayStart` and `minuteStart`). `recent` is newest first; `usage` lists only tokens used today,
 * busiest first. Never the hash.
 */
export async function listAllApiTokens(
  db: Executor,
  opts: { sort: 'recent' | 'usage'; limit: number; offset: number; dayStart: Date; minuteStart: Date },
): Promise<AdminTokenPage> {
  const count = (kind: ApiTokenWindowKind, start: Date): SQL<number> =>
    sql<number>`coalesce((select sum(u.count) from api_token_usage u where u.token_id = ${apiTokens.id} and u.window_kind = ${kind} and u.window_start = ${start.toISOString()}::timestamptz), 0)::int`;
  const today = count('day', opts.dayStart);
  const filter = opts.sort === 'usage' ? sql`${today} > 0` : undefined;
  const items = await db
    .select({
      ...listed,
      ownerName: users.name,
      ownerHandle: users.handle,
      requestsToday: today,
      requestsThisMinute: count('minute', opts.minuteStart),
    })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.ownerUserId))
    .where(filter)
    .orderBy(
      ...(opts.sort === 'usage'
        ? [sql`${today} desc`, sql`${apiTokens.lastUsedAt} desc nulls last`]
        : [sql`${apiTokens.dateCreated} desc`]),
      asc(apiTokens.id),
    )
    .limit(opts.limit)
    .offset(opts.offset);
  const [{ n = 0 } = {}] = await db.select({ n: sql<number>`count(*)::int` }).from(apiTokens).where(filter);
  return { total: n, items };
}

/** Revokes any live token, whoever owns it (the operator's switch). True when it was live. */
export async function revokeApiTokenAsAdmin(db: Executor, id: string, now: Date): Promise<boolean> {
  const done = await db
    .update(apiTokens)
    .set({ revokedAt: now })
    .where(and(eq(apiTokens.id, id), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id });
  return done.length > 0;
}
