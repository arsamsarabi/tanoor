// Comments, votes and comment reports. Thin data access: who may comment, vote or read is the server's rule
// (apps/server/src/engagement); the only filtering here is what a viewer never sees of other people's comments.
import type { ReportReason } from '@tanoor/core/instance';
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import {
  commentReports,
  commentVotes,
  recipeComments,
  recipeReviews,
  recipes,
  recipeVotes,
  reviewReports,
  userBlocks,
  users,
} from '../schema';

export interface CommentRow {
  id: string;
  recipeId: string;
  parentCommentId: string | null;
  text: string;
  authorUserId: string;
  authorName: string;
  /** The author's public page address, only while that page is on. */
  authorHandle: string | null;
  dateCreated: Date;
  hiddenAt: Date | null;
  up: number;
  down: number;
  /** The viewer's own vote: 1, -1 or 0. */
  mine: number;
}

const LIST_MAX = 500;

const votesOf = (commentId: SQL, value: number): SQL<number> =>
  sql<number>`(select count(*)::int from ${commentVotes} v where v.comment_id = ${commentId} and v.value = ${value})`;

/**
 * A recipe's comments, oldest first. What a viewer never sees: an admin-hidden comment (but its author does),
 * and comments by cooks the viewer blocked.
 */
export async function listComments(db: Executor, recipeId: string, viewerId: string | null): Promise<CommentRow[]> {
  const id = sql`${recipeComments.id}`;
  return db
    .select({
      id: recipeComments.id,
      recipeId: recipeComments.recipeId,
      parentCommentId: recipeComments.parentCommentId,
      text: recipeComments.text,
      authorUserId: recipeComments.authorUserId,
      authorName: users.name,
      authorHandle: sql<
        string | null
      >`case when ${users.profilePublic} and not ${users.banned} then ${users.handle} end`,
      dateCreated: recipeComments.dateCreated,
      hiddenAt: recipeComments.hiddenAt,
      up: votesOf(id, 1),
      down: votesOf(id, -1),
      mine: viewerId
        ? sql<number>`coalesce((select v.value from ${commentVotes} v where v.comment_id = ${id} and v.user_id = ${viewerId}), 0)::int`
        : sql<number>`0`,
    })
    .from(recipeComments)
    .innerJoin(users, eq(users.id, recipeComments.authorUserId))
    .where(
      and(
        eq(recipeComments.recipeId, recipeId),
        viewerId
          ? or(isNull(recipeComments.hiddenAt), eq(recipeComments.authorUserId, viewerId))
          : isNull(recipeComments.hiddenAt),
        viewerId
          ? sql`not exists (select 1 from ${userBlocks} b where b.user_id = ${viewerId} and b.blocks_user_id = ${recipeComments.authorUserId})`
          : undefined,
      ),
    )
    .orderBy(asc(recipeComments.dateCreated), asc(recipeComments.id))
    .limit(LIST_MAX);
}

export async function findComment(
  db: Executor,
  id: string,
): Promise<
  | Pick<
      typeof recipeComments.$inferSelect,
      'id' | 'recipeId' | 'authorUserId' | 'parentCommentId' | 'hiddenAt' | 'text'
    >
  | undefined
> {
  const [row] = await db
    .select({
      id: recipeComments.id,
      recipeId: recipeComments.recipeId,
      authorUserId: recipeComments.authorUserId,
      parentCommentId: recipeComments.parentCommentId,
      hiddenAt: recipeComments.hiddenAt,
      text: recipeComments.text,
    })
    .from(recipeComments)
    .where(eq(recipeComments.id, id));
  return row;
}

export async function insertComment(
  db: Executor,
  values: { id: string; recipeId: string; authorUserId: string; parentCommentId: string | null; text: string },
): Promise<void> {
  await db.insert(recipeComments).values(values);
}

/** Deletes the comment and, through the cascade, its replies, votes and reports. */
export async function deleteComment(db: Executor, id: string): Promise<boolean> {
  const rows = await db.delete(recipeComments).where(eq(recipeComments.id, id)).returning({ id: recipeComments.id });
  return rows.length > 0;
}

/** 1, -1, or 0 to take the vote back. */
export async function setCommentVote(db: Executor, commentId: string, userId: string, value: number): Promise<void> {
  if (value === 0) {
    await db.delete(commentVotes).where(and(eq(commentVotes.commentId, commentId), eq(commentVotes.userId, userId)));
    return;
  }
  await db
    .insert(commentVotes)
    .values({ commentId, userId, value })
    .onConflictDoUpdate({ target: [commentVotes.commentId, commentVotes.userId], set: { value } });
}

export async function setRecipeVote(db: Executor, recipeId: string, userId: string, value: number): Promise<void> {
  if (value === 0) {
    await db.delete(recipeVotes).where(and(eq(recipeVotes.recipeId, recipeId), eq(recipeVotes.userId, userId)));
    return;
  }
  await db
    .insert(recipeVotes)
    .values({ recipeId, userId, value })
    .onConflictDoUpdate({ target: [recipeVotes.recipeId, recipeVotes.userId], set: { value } });
}

export async function recipeVoteTotals(
  db: Executor,
  recipeId: string,
  viewerId: string | null,
): Promise<{ up: number; down: number; mine: number }> {
  const [row] = await db
    .select({
      up: sql<number>`count(*) filter (where ${recipeVotes.value} = 1)::int`,
      down: sql<number>`count(*) filter (where ${recipeVotes.value} = -1)::int`,
      mine: viewerId
        ? sql<number>`coalesce(max(${recipeVotes.value}) filter (where ${recipeVotes.userId} = ${viewerId}), 0)::int`
        : sql<number>`0`,
    })
    .from(recipeVotes)
    .where(eq(recipeVotes.recipeId, recipeId));
  return row ?? { up: 0, down: 0, mine: 0 };
}

/** One report per person and comment: a repeat changes nothing, unless an admin already resolved it. */
export async function createCommentReport(
  db: Executor,
  values: { id: string; commentId: string; reporterUserId: string; reason: ReportReason; note: string | null },
): Promise<void> {
  await db
    .insert(commentReports)
    .values(values)
    .onConflictDoUpdate({
      target: [commentReports.commentId, commentReports.reporterUserId],
      set: { reason: values.reason, note: values.note, status: 'open', dateCreated: new Date(), dateResolved: null },
      setWhere: eq(commentReports.status, 'resolved'),
    });
}

export interface CommentModerationItem {
  commentId: string;
  text: string;
  authorName: string;
  recipeId: string;
  recipeName: string;
  hiddenAt: Date | null;
  openReports: number;
  reports: { reason: ReportReason; note: string | null; dateCreated: Date }[];
}

const QUEUE_MAX = 100;
const REASONS_SHOWN = 20;

/** Comments with open reports or hidden by an admin, most reported first. */
export async function listCommentModeration(db: Executor): Promise<CommentModerationItem[]> {
  const openCount = sql<number>`count(${commentReports.id}) filter (where ${commentReports.status} = 'open')::int`;
  const rows = await db
    .select({
      commentId: recipeComments.id,
      text: recipeComments.text,
      authorName: users.name,
      recipeId: recipes.id,
      recipeName: recipes.name,
      hiddenAt: recipeComments.hiddenAt,
      openReports: openCount,
    })
    .from(recipeComments)
    .innerJoin(users, eq(users.id, recipeComments.authorUserId))
    .innerJoin(recipes, eq(recipes.id, recipeComments.recipeId))
    .leftJoin(commentReports, eq(commentReports.commentId, recipeComments.id))
    .groupBy(recipeComments.id, users.name, recipes.id)
    .having(or(isNotNull(recipeComments.hiddenAt), sql`${openCount} > 0`))
    .orderBy(desc(openCount), desc(recipeComments.dateCreated))
    .limit(QUEUE_MAX);
  if (rows.length === 0) return [];
  const reports = await db
    .select({
      commentId: commentReports.commentId,
      reason: commentReports.reason,
      note: commentReports.note,
      dateCreated: commentReports.dateCreated,
    })
    .from(commentReports)
    .where(
      and(
        eq(commentReports.status, 'open'),
        inArray(
          commentReports.commentId,
          rows.map((r) => r.commentId),
        ),
      ),
    )
    .orderBy(desc(commentReports.dateCreated));
  return rows.map((r) => ({
    ...r,
    reports: reports
      .filter((p) => p.commentId === r.commentId)
      .slice(0, REASONS_SHOWN)
      .map(({ commentId: _c, ...rest }) => rest),
  }));
}

export async function resolveCommentReports(db: Executor, commentId: string): Promise<void> {
  await db
    .update(commentReports)
    .set({ status: 'resolved', dateResolved: new Date() })
    .where(and(eq(commentReports.commentId, commentId), eq(commentReports.status, 'open')));
}

/** Hides or unhides; false when there is no such comment. Hiding resolves the open reports. */
export async function setCommentHidden(db: Executor, commentId: string, hidden: boolean): Promise<boolean> {
  const rows = await db
    .update(recipeComments)
    .set({ hiddenAt: hidden ? new Date() : null })
    .where(eq(recipeComments.id, commentId))
    .returning({ id: recipeComments.id });
  if (rows.length > 0 && hidden) await resolveCommentReports(db, commentId);
  return rows.length > 0;
}

export interface ReviewRow {
  id: string;
  hiddenAt: Date | null;
  authorUserId: string;
  authorName: string;
  authorHandle: string | null;
  rating: number;
  text: string | null;
  dateModified: Date;
}

/** Newest first, without reviews by cooks the viewer blocked. */
export async function listReviews(db: Executor, recipeId: string, viewerId: string | null): Promise<ReviewRow[]> {
  return db
    .select({
      id: recipeReviews.id,
      hiddenAt: recipeReviews.hiddenAt,
      authorUserId: recipeReviews.authorUserId,
      authorName: users.name,
      authorHandle: sql<
        string | null
      >`case when ${users.profilePublic} and not ${users.banned} then ${users.handle} end`,
      rating: recipeReviews.rating,
      text: recipeReviews.text,
      dateModified: recipeReviews.dateModified,
    })
    .from(recipeReviews)
    .innerJoin(users, eq(users.id, recipeReviews.authorUserId))
    .where(
      and(
        eq(recipeReviews.recipeId, recipeId),
        viewerId
          ? or(isNull(recipeReviews.hiddenAt), eq(recipeReviews.authorUserId, viewerId))
          : isNull(recipeReviews.hiddenAt),
        viewerId
          ? sql`not exists (select 1 from ${userBlocks} b where b.user_id = ${viewerId} and b.blocks_user_id = ${recipeReviews.authorUserId})`
          : undefined,
      ),
    )
    .orderBy(desc(recipeReviews.dateModified))
    .limit(LIST_MAX);
}

export async function ratingSummary(
  db: Executor,
  recipeId: string,
): Promise<{ count: number; average: number | null }> {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      average: sql<number | null>`round(avg(${recipeReviews.rating})::numeric, 1)::float8`,
    })
    .from(recipeReviews)
    .where(and(eq(recipeReviews.recipeId, recipeId), isNull(recipeReviews.hiddenAt)));
  return row ?? { count: 0, average: null };
}

export async function saveReview(
  db: Executor,
  values: { recipeId: string; authorUserId: string; rating: number; text: string | null },
): Promise<void> {
  await db
    .insert(recipeReviews)
    .values({ id: crypto.randomUUID(), ...values })
    .onConflictDoUpdate({
      target: [recipeReviews.recipeId, recipeReviews.authorUserId],
      set: { rating: values.rating, text: values.text, dateModified: new Date() },
    });
}

export async function deleteReview(db: Executor, recipeId: string, authorUserId: string): Promise<void> {
  await db
    .delete(recipeReviews)
    .where(and(eq(recipeReviews.recipeId, recipeId), eq(recipeReviews.authorUserId, authorUserId)));
}

export async function findReview(
  db: Executor,
  id: string,
): Promise<
  { id: string; recipeId: string; authorUserId: string; hiddenAt: Date | null; text: string | null } | undefined
> {
  const [row] = await db
    .select({
      id: recipeReviews.id,
      recipeId: recipeReviews.recipeId,
      authorUserId: recipeReviews.authorUserId,
      hiddenAt: recipeReviews.hiddenAt,
      text: recipeReviews.text,
    })
    .from(recipeReviews)
    .where(eq(recipeReviews.id, id));
  return row;
}

export async function createReviewReport(
  db: Executor,
  values: { id: string; reviewId: string; reporterUserId: string; reason: ReportReason; note: string | null },
): Promise<void> {
  await db
    .insert(reviewReports)
    .values(values)
    .onConflictDoUpdate({
      target: [reviewReports.reviewId, reviewReports.reporterUserId],
      set: { reason: values.reason, note: values.note, status: 'open', dateCreated: new Date(), dateResolved: null },
      setWhere: eq(reviewReports.status, 'resolved'),
    });
}

export interface ReviewModerationItem {
  reviewId: string;
  rating: number;
  text: string | null;
  authorName: string;
  recipeId: string;
  recipeName: string;
  hiddenAt: Date | null;
  openReports: number;
  reports: { reason: ReportReason; note: string | null; dateCreated: Date }[];
}

/** Ratings with open reports or hidden by an admin, most reported first. */
export async function listReviewModeration(db: Executor): Promise<ReviewModerationItem[]> {
  const openCount = sql<number>`count(${reviewReports.id}) filter (where ${reviewReports.status} = 'open')::int`;
  const rows = await db
    .select({
      reviewId: recipeReviews.id,
      rating: recipeReviews.rating,
      text: recipeReviews.text,
      authorName: users.name,
      recipeId: recipes.id,
      recipeName: recipes.name,
      hiddenAt: recipeReviews.hiddenAt,
      openReports: openCount,
    })
    .from(recipeReviews)
    .innerJoin(users, eq(users.id, recipeReviews.authorUserId))
    .innerJoin(recipes, eq(recipes.id, recipeReviews.recipeId))
    .leftJoin(reviewReports, eq(reviewReports.reviewId, recipeReviews.id))
    .groupBy(recipeReviews.id, users.name, recipes.id)
    .having(or(isNotNull(recipeReviews.hiddenAt), sql`${openCount} > 0`))
    .orderBy(desc(openCount), desc(recipeReviews.dateModified))
    .limit(QUEUE_MAX);
  if (rows.length === 0) return [];
  const reports = await db
    .select({
      reviewId: reviewReports.reviewId,
      reason: reviewReports.reason,
      note: reviewReports.note,
      dateCreated: reviewReports.dateCreated,
    })
    .from(reviewReports)
    .where(
      and(
        eq(reviewReports.status, 'open'),
        inArray(
          reviewReports.reviewId,
          rows.map((r) => r.reviewId),
        ),
      ),
    )
    .orderBy(desc(reviewReports.dateCreated));
  return rows.map((r) => ({
    ...r,
    reports: reports
      .filter((p) => p.reviewId === r.reviewId)
      .slice(0, REASONS_SHOWN)
      .map(({ reviewId: _r, ...rest }) => rest),
  }));
}

export async function resolveReviewReports(db: Executor, reviewId: string): Promise<void> {
  await db
    .update(reviewReports)
    .set({ status: 'resolved', dateResolved: new Date() })
    .where(and(eq(reviewReports.reviewId, reviewId), eq(reviewReports.status, 'open')));
}

/** Hides or unhides; false when there is no such rating. Hiding resolves the open reports. */
export async function setReviewHidden(db: Executor, reviewId: string, hidden: boolean): Promise<boolean> {
  const rows = await db
    .update(recipeReviews)
    .set({ hiddenAt: hidden ? new Date() : null })
    .where(eq(recipeReviews.id, reviewId))
    .returning({ id: recipeReviews.id });
  if (rows.length > 0 && hidden) await resolveReviewReports(db, reviewId);
  return rows.length > 0;
}

export async function deleteReviewById(db: Executor, id: string): Promise<boolean> {
  const rows = await db.delete(recipeReviews).where(eq(recipeReviews.id, id)).returning({ id: recipeReviews.id });
  return rows.length > 0;
}
