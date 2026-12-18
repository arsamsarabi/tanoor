// The instance's settings (one row, id 1) and the invite links invite-only registration uses.
import { MEASUREMENTS } from '@tanoor/core/instance';
import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const instanceSettings = pgTable(
  'instance_settings',
  {
    id: integer('id').primaryKey().default(1),
    instanceName: text('instance_name').notNull().default('Tanoor'),
    /** personal | private_community | public_community; null until the admin finishes setup. */
    purpose: text('purpose', { enum: ['personal', 'private_community', 'public_community'] }),
    // The rest start as the Personal preset (packages/core/src/instance/presets.ts).
    registration: text('registration', { enum: ['single_user', 'invite_only', 'open'] })
      .notNull()
      .default('single_user'),
    exploreSignedOut: boolean('explore_signed_out').notNull().default(false),
    reportButton: boolean('report_button').notNull().default(false),
    /** Follows and Followers visibility. Off: nobody counts as a follower, so Followers recipes are owner-only. */
    social: boolean('social').notNull().default(false),
    /** Extension: schema.org has no unit-system term. What users who haven't chosen see. */
    defaultMeasurement: text('default_measurement', { enum: MEASUREMENTS }).notNull().default('metric'),
    features: jsonb('features').$type<{ subscriptions: boolean }>().notNull().default({ subscriptions: false }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check('instance_settings_single_row', sql`${t.id} = 1`),
    check('instance_settings_measurement_vocab', sql`${t.defaultMeasurement} in ('metric','imperial','as_authored')`),
  ],
);

export const invites = pgTable(
  'invites',
  {
    id: text('id').primaryKey(),
    /** SHA-256 of the link's token, hex. The token itself is only ever in the link. */
    tokenHash: text('token_hash').notNull().unique(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    usedBy: text('used_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('invites_created_by_idx').on(t.createdBy), index('invites_used_by_idx').on(t.usedBy)],
);
