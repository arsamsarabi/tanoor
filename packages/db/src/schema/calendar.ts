// Calendar connections: what a calendar app signs in with, and the CalDAV change log over the meal plan.
import { sql } from 'drizzle-orm';
import { bigserial, boolean, check, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { households } from './households';
import { mealPlanEntries } from './meal-plans';

export const CALENDAR_CREDENTIAL_KINDS = ['password', 'feed'] as const;
export type CalendarCredentialKind = (typeof CALENDAR_CREDENTIAL_KINDS)[number];

/** App passwords (they open /dav only) and the feed link's token. Only a SHA-256 is stored. */
export const calendarCredentials = pgTable(
  'calendar_credentials',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: CALENDAR_CREDENTIAL_KINDS }).notNull(),
    name: text('name').notNull(),
    secretHash: text('secret_hash').notNull().unique(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [
    index('calendar_credentials_user_idx').on(t.userId),
    // One feed link per person: a new one replaces it.
    uniqueIndex('calendar_credentials_feed_idx').on(t.userId).where(sql`${t.kind} = 'feed'`),
  ],
);

/** The zone a person's UTC times are read and written in. */
export const calendarSettings = pgTable('calendar_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  timeZone: text('time_zone').notNull(),
});

/** What a calendar app gave a meal that the plan has no place for. */
export const mealPlanCaldav = pgTable('meal_plan_caldav', {
  entryId: uuid('entry_id')
    .primaryKey()
    .references(() => mealPlanEntries.id, { onDelete: 'cascade' }),
  /** The event's UID, when the app chose it. */
  uid: text('uid').notNull(),
  extra: text('extra'),
});

/**
 * One row per meal a calendar has held, bumped to a new `seq` on every change; a removed meal keeps its row
 * as a tombstone. A calendar's ctag and sync-token are its highest seq, an object's ETag its row's seq.
 * Written by triggers (the migration after this table's), so every path that writes a meal logs it.
 */
export const mealPlanChanges = pgTable(
  'meal_plan_changes',
  {
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id').references(() => households.id, { onDelete: 'cascade' }),
    /** No foreign key: the row outlives the meal. */
    entryId: uuid('entry_id').notNull(),
    /** The object's URL name, `<name>.ics`. */
    name: text('name').notNull(),
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    deleted: boolean('deleted').notNull().default(false),
  },
  (t) => [
    check('meal_plan_changes_one_plan', sql`num_nonnulls(${t.ownerUserId}, ${t.householdId}) = 1`),
    uniqueIndex('meal_plan_changes_owner_idx').on(t.ownerUserId, t.entryId).where(sql`${t.ownerUserId} is not null`),
    uniqueIndex('meal_plan_changes_household_idx')
      .on(t.householdId, t.entryId)
      .where(sql`${t.householdId} is not null`),
    index('meal_plan_changes_owner_seq_idx').on(t.ownerUserId, t.seq),
    index('meal_plan_changes_household_seq_idx').on(t.householdId, t.seq),
  ],
);
