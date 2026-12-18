// Comments on recipes and votes on both (Phase 6). Reads and writes go through apps/server/src/engagement, which
// decides who may engage with what; these tables only keep the rows honest.
import { REPORT_REASONS, REPORT_STATUSES } from '@tanoor/core/instance';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { recipes } from './recipes';

/**
 * schema.org Comment: `text`, `author`, `dateCreated`, `parentItem` (a reply's comment). One level of replies is
 * enforced by the service; deleting a comment deletes its replies. `hidden_at` is an extension: an admin hid it.
 */
export const recipeComments = pgTable(
  'recipe_comments',
  {
    id: uuid('id').primaryKey(),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    authorUserId: text('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentCommentId: uuid('parent_comment_id').references((): AnyPgColumn => recipeComments.id, {
      onDelete: 'cascade',
    }),
    text: text('text').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
  },
  (t) => [
    index('recipe_comments_recipe_idx').on(t.recipeId, t.dateCreated),
    index('recipe_comments_parent_idx').on(t.parentCommentId),
    index('recipe_comments_author_idx').on(t.authorUserId),
  ],
);

/** Extension: schema.org's `upvoteCount` and `downvoteCount` have no per-voter record. +1 or -1, one per person. */
export const commentVotes = pgTable(
  'comment_votes',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => recipeComments.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    value: smallint('value').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.commentId, t.userId] }),
    index('comment_votes_user_idx').on(t.userId),
    check('comment_votes_value', sql`${t.value} in (-1, 1)`),
  ],
);

export const recipeVotes = pgTable(
  'recipe_votes',
  {
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    value: smallint('value').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.recipeId, t.userId] }),
    index('recipe_votes_user_idx').on(t.userId),
    check('recipe_votes_value', sql`${t.value} in (-1, 1)`),
  ],
);

/** Reports on comments, for the admin's queue. Like recipe_reports: one per person and comment. */
export const commentReports = pgTable(
  'comment_reports',
  {
    id: uuid('id').primaryKey(),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => recipeComments.id, { onDelete: 'cascade' }),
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
    unique('comment_reports_comment_reporter_unique').on(t.commentId, t.reporterUserId),
    index('comment_reports_status_idx').on(t.status, t.dateCreated),
    check('comment_reports_reason_vocab', sql`${t.reason} in ('spam','offensive','copyright','other')`),
    check('comment_reports_status_vocab', sql`${t.status} in ('open','resolved')`),
  ],
);

/** schema.org Review: `reviewRating` 1 to 5 and an optional `reviewBody`. One per cook and recipe, never the owner's. */
export const recipeReviews = pgTable(
  'recipe_reviews',
  {
    id: uuid('id').primaryKey(),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    authorUserId: text('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: smallint('rating').notNull(),
    text: text('text'),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    dateModified: timestamp('date_modified', { withTimezone: true }).notNull().defaultNow(),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
  },
  (t) => [
    unique('recipe_reviews_recipe_author_unique').on(t.recipeId, t.authorUserId),
    index('recipe_reviews_author_idx').on(t.authorUserId),
    check('recipe_reviews_rating', sql`${t.rating} between 1 and 5`),
  ],
);

/** Reports on a rating's words, for the admin's queue. Like comment_reports. */
export const reviewReports = pgTable(
  'review_reports',
  {
    id: uuid('id').primaryKey(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => recipeReviews.id, { onDelete: 'cascade' }),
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
    unique('review_reports_review_reporter_unique').on(t.reviewId, t.reporterUserId),
    index('review_reports_status_idx').on(t.status, t.dateCreated),
    check('review_reports_reason_vocab', sql`${t.reason} in ('spam','offensive','copyright','other')`),
    check('review_reports_status_vocab', sql`${t.status} in ('open','resolved')`),
  ],
);
