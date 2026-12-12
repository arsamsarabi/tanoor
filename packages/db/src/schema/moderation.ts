// Reports on recipes, for the admin's review queue. Nobody but an admin reads them (apps/server/src/moderation).
import { REPORT_REASONS, REPORT_STATUSES } from '@tanoor/core/instance';
import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { recipes } from './recipes';

export const recipeReports = pgTable(
  'recipe_reports',
  {
    id: uuid('id').primaryKey(),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    reporterUserId: text('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason', { enum: REPORT_REASONS }).notNull(),
    note: text('note'),
    status: text('status', { enum: REPORT_STATUSES }).notNull().default('open'),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    dateResolved: timestamp('date_resolved', { withTimezone: true }),
  },
  (t) => [
    // One report per person and recipe: a repeat is a no-op, so nobody can flood the queue.
    unique('recipe_reports_recipe_reporter_unique').on(t.recipeId, t.reporterUserId),
    index('recipe_reports_status_idx').on(t.status, t.dateCreated),
    check('recipe_reports_reason_vocab', sql`${t.reason} in ('spam','offensive','copyright','other')`),
    check('recipe_reports_status_vocab', sql`${t.status} in ('open','resolved')`),
  ],
);
