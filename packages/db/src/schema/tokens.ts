// API tokens (personal access tokens) and their per-window request counters. Infrastructure tables, so plain
// names rather than schema.org ones. Only a SHA-256 of the secret is stored. Neither table is in the backup:
// like sessions and app passwords, a restore clears them and people create tokens again.
import { API_TOKEN_SCOPES, API_TOKEN_WINDOW_KINDS } from '@tanoor/core/tokens';
import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const apiTokens = pgTable(
  'api_tokens',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** The first characters of the secret (`tnr_` and four more), shown so a person can tell tokens apart. */
    prefix: text('prefix').notNull(),
    secretHash: text('secret_hash').notNull().unique(),
    scopes: text('scopes', { enum: API_TOKEN_SCOPES }).array().notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [index('api_tokens_owner_idx').on(t.ownerUserId)],
);

/** Requests a token made in one fixed window. Old windows are swept by the API (see repo/tokens.ts). */
export const apiTokenUsage = pgTable(
  'api_token_usage',
  {
    tokenId: uuid('token_id')
      .notNull()
      .references(() => apiTokens.id, { onDelete: 'cascade' }),
    windowKind: text('window_kind', { enum: API_TOKEN_WINDOW_KINDS }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: bigint('count', { mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tokenId, t.windowKind, t.windowStart] }),
    index('api_token_usage_window_idx').on(t.windowStart),
    check('api_token_usage_count_positive', sql`${t.count} > 0`),
  ],
);
