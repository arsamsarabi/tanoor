// Who follows whom and who has blocked whom (Phase 6). Both are one row per pair; deleting either account
// deletes the row.
import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './auth';

/** schema.org Person.follows: `user_id` follows `follows_user_id`. Open: following needs nobody's approval. */
export const userFollows = pgTable(
  'user_follows',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followsUserId: text('follows_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.followsUserId] }),
    index('user_follows_follows_idx').on(t.followsUserId),
    check('user_follows_not_self', sql`${t.userId} <> ${t.followsUserId}`),
  ],
);

/**
 * Extension: schema.org has no term for blocking a person. `user_id` blocks `blocks_user_id`: neither can
 * follow the other, and any follow between them is removed when the block is made.
 */
export const userBlocks = pgTable(
  'user_blocks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blocksUserId: text('blocks_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.blocksUserId] }),
    index('user_blocks_blocks_idx').on(t.blocksUserId),
    check('user_blocks_not_self', sql`${t.userId} <> ${t.blocksUserId}`),
  ],
);
