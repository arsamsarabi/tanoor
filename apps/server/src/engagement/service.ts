// Comments and votes on shared recipes. One rule decides who may take part: the recipe must be readable by the
// viewer and be one of the visibilities listed in ENGAGEABLE, and the instance's social switch must be on.
// Anything else is a 404 for a recipe the viewer can't read, so nothing here reveals that it exists.
import type { z } from '@hono/zod-openapi';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import type { ReportReason, Visibility } from '@tanoor/core/instance';
import { type Db, repo } from '@tanoor/db';
import { getRecipe } from '@/recipes/recipes-service';
import { SOCIAL_OFF } from '@/social/routes';
import type { Comment, CommentModerationItem, Engagement, ReviewModerationItem } from './schemas';

export const NOT_FOUND = 'Not found';
export const REPORTS_OFF = 'Reports are turned off on this Tanoor.';

/** Written as a list so a new visibility is not open to comments until someone decides. */
const ENGAGEABLE: Record<Visibility, boolean> = { private: false, followers: true, unlisted: true, public: true };

type Row = Awaited<ReturnType<typeof getRecipe>>;
type View = Omit<z.infer<typeof Comment>, 'replies'>;

const notFound = (): NotFoundError => new NotFoundError(NOT_FOUND);

/** The recipe, when the viewer may read it and it takes comments; else 404. Social off is a 403. */
async function engageable(db: Db, recipeId: string, viewerId: string | null): Promise<Row> {
  if (!(await repo.findInstanceSettings(db)).social) throw new ForbiddenError(SOCIAL_OFF);
  const recipe = await getRecipe(db, recipeId, viewerId);
  if (!ENGAGEABLE[recipe.visibility]) throw notFound();
  return recipe;
}

/** Writing needs the recipe in the open and no block between the writer and its owner. */
async function mayWrite(db: Db, recipe: Row, userId: string): Promise<void> {
  if (recipe.hiddenAt || (await repo.blockedEitherWay(db, recipe.ownerUserId, userId))) throw notFound();
}

const isAdmin = async (db: Db, userId: string | null): Promise<boolean> =>
  userId !== null && (await repo.findUserRole(db, userId)) === 'admin';

export async function overview(db: Db, recipeId: string, viewerId: string | null): Promise<z.infer<typeof Engagement>> {
  const recipe = await engageable(db, recipeId, viewerId);
  const [rows, votes, admin, blocked, reviews, rating] = await Promise.all([
    repo.listComments(db, recipeId, viewerId),
    repo.recipeVoteTotals(db, recipeId, viewerId),
    isAdmin(db, viewerId),
    viewerId === null ? false : repo.blockedEitherWay(db, recipe.ownerUserId, viewerId),
    repo.listReviews(db, recipeId, viewerId),
    repo.ratingSummary(db, recipeId),
  ]);
  const view = (r: repo.CommentRow): View => ({
    id: r.id,
    text: r.text,
    author: { name: r.authorName, handle: r.authorHandle },
    mine: r.authorUserId === viewerId,
    byOwner: r.authorUserId === recipe.ownerUserId,
    dateCreated: r.dateCreated.toISOString(),
    upvoteCount: r.up,
    downvoteCount: r.down,
    myVote: r.mine === 1 ? 1 : r.mine === -1 ? -1 : 0,
    hidden: r.hiddenAt !== null,
    canDelete: r.authorUserId === viewerId || recipe.ownerUserId === viewerId || admin,
  });
  const top = rows.filter((r) => r.parentCommentId === null).map((r) => ({ ...view(r), replies: [] as View[] }));
  const byId = new Map(top.map((c) => [c.id, c]));
  // A reply whose parent is hidden from this viewer goes with it.
  for (const r of rows) if (r.parentCommentId) byId.get(r.parentCommentId)?.replies.push(view(r));
  const comments = top.reverse();
  return {
    upvoteCount: votes.up,
    downvoteCount: votes.down,
    myVote: votes.mine === 1 ? 1 : votes.mine === -1 ? -1 : 0,
    canEngage: viewerId !== null && !recipe.hiddenAt && !blocked,
    canReview: viewerId !== null && !recipe.hiddenAt && !blocked && recipe.ownerUserId !== viewerId,
    ratingCount: rating.count,
    ratingValue: rating.average,
    reviews: reviews.map((r) => ({
      id: r.id,
      hidden: r.hiddenAt !== null,
      author: { name: r.authorName, handle: r.authorHandle },
      mine: r.authorUserId === viewerId,
      rating: r.rating,
      text: r.text,
      date: r.dateModified.toISOString(),
    })),
    comments,
  };
}

export async function postComment(
  db: Db,
  userId: string,
  recipeId: string,
  input: { text: string; parentId: string | null },
): Promise<void> {
  const recipe = await engageable(db, recipeId, userId);
  await mayWrite(db, recipe, userId);
  if (input.parentId) {
    const parent = await repo.findComment(db, input.parentId);
    // A reply goes under a top-level comment on this recipe that the writer can see and isn't blocked from.
    if (!parent || parent.recipeId !== recipeId || parent.hiddenAt) throw notFound();
    if (parent.parentCommentId) throw new ValidationError('You can reply to a comment, not to a reply.');
    if (await repo.blockedEitherWay(db, parent.authorUserId, userId)) throw notFound();
  }
  await repo.insertComment(db, {
    id: crypto.randomUUID(),
    recipeId,
    authorUserId: userId,
    parentCommentId: input.parentId,
    text: input.text,
  });
}

/** The author, the recipe's owner or an admin; anyone else gets a 404. Works with social off, so content can go. */
export async function deleteComment(db: Db, userId: string, commentId: string): Promise<void> {
  const comment = await repo.findComment(db, commentId);
  const recipe = comment && (await repo.findRecipe(db, comment.recipeId));
  if (!comment || !recipe) throw notFound();
  const allowed = comment.authorUserId === userId || recipe.ownerUserId === userId || (await isAdmin(db, userId));
  if (!allowed) throw notFound();
  await repo.deleteComment(db, commentId);
}

export async function voteOnRecipe(db: Db, userId: string, recipeId: string, value: number): Promise<void> {
  const recipe = await engageable(db, recipeId, userId);
  await mayWrite(db, recipe, userId);
  if (recipe.ownerUserId === userId) throw new ValidationError("You can't vote on your own recipe.");
  await repo.setRecipeVote(db, recipeId, userId, value);
}

/** The comment and its recipe when the user may see both; else 404. */
async function visibleComment(
  db: Db,
  userId: string,
  commentId: string,
): Promise<{ comment: NonNullable<Awaited<ReturnType<typeof repo.findComment>>>; recipe: Row }> {
  const comment = await repo.findComment(db, commentId);
  if (!comment) throw notFound();
  const recipe = await engageable(db, comment.recipeId, userId);
  if (comment.hiddenAt && comment.authorUserId !== userId) throw notFound();
  return { comment, recipe };
}

export async function voteOnComment(db: Db, userId: string, commentId: string, value: number): Promise<void> {
  const { comment, recipe } = await visibleComment(db, userId, commentId);
  await mayWrite(db, recipe, userId);
  if (comment.authorUserId === userId) throw new ValidationError("You can't vote on your own comment.");
  if (await repo.blockedEitherWay(db, comment.authorUserId, userId)) throw notFound();
  await repo.setCommentVote(db, commentId, userId, value);
}

export async function reportComment(
  db: Db,
  userId: string,
  commentId: string,
  report: { reason: ReportReason; note: string | null },
): Promise<void> {
  if (!(await repo.findInstanceSettings(db)).reportButton) throw new ForbiddenError(REPORTS_OFF);
  const { comment } = await visibleComment(db, userId, commentId);
  if (comment.authorUserId === userId) throw new ValidationError("You can't report your own comment.");
  await repo.createCommentReport(db, { id: crypto.randomUUID(), commentId, reporterUserId: userId, ...report });
}

export async function commentQueue(db: Db): Promise<z.infer<typeof CommentModerationItem>[]> {
  return (await repo.listCommentModeration(db)).map((i) => ({
    comment: { id: i.commentId, text: i.text, authorName: i.authorName },
    recipe: { id: i.recipeId, name: i.recipeName },
    hidden: i.hiddenAt !== null,
    openReports: i.openReports,
    reports: i.reports.map((r) => ({ reason: r.reason, note: r.note, date: r.dateCreated.toISOString() })),
  }));
}

export async function setCommentHidden(db: Db, commentId: string, hidden: boolean): Promise<void> {
  if (!(await repo.setCommentHidden(db, commentId, hidden))) throw notFound();
}

export async function dismissCommentReports(db: Db, commentId: string): Promise<void> {
  if (!(await repo.findComment(db, commentId))) throw notFound();
  await repo.resolveCommentReports(db, commentId);
}

/** One review per cook and recipe: saving again replaces it. Never on your own recipe. */
export async function saveReview(
  db: Db,
  userId: string,
  recipeId: string,
  review: { rating: number; text: string | null },
): Promise<void> {
  const recipe = await engageable(db, recipeId, userId);
  await mayWrite(db, recipe, userId);
  if (recipe.ownerUserId === userId) throw new ValidationError("You can't review your own recipe.");
  await repo.saveReview(db, { recipeId, authorUserId: userId, ...review });
}

/** Your own review, even with social off, so it can always be taken back. */
export async function deleteReview(db: Db, userId: string, recipeId: string): Promise<void> {
  await repo.deleteReview(db, recipeId, userId);
}

/** The rating and its recipe when the user may see both; else 404. */
async function visibleReview(
  db: Db,
  userId: string,
  reviewId: string,
): Promise<NonNullable<Awaited<ReturnType<typeof repo.findReview>>>> {
  const review = await repo.findReview(db, reviewId);
  if (!review) throw notFound();
  await engageable(db, review.recipeId, userId);
  if (review.hiddenAt && review.authorUserId !== userId) throw notFound();
  return review;
}

export async function reportReview(
  db: Db,
  userId: string,
  reviewId: string,
  report: { reason: ReportReason; note: string | null },
): Promise<void> {
  if (!(await repo.findInstanceSettings(db)).reportButton) throw new ForbiddenError(REPORTS_OFF);
  const review = await visibleReview(db, userId, reviewId);
  if (review.authorUserId === userId) throw new ValidationError("You can't report your own rating.");
  await repo.createReviewReport(db, { id: crypto.randomUUID(), reviewId, reporterUserId: userId, ...report });
}

export async function reviewQueue(db: Db): Promise<z.infer<typeof ReviewModerationItem>[]> {
  return (await repo.listReviewModeration(db)).map((i) => ({
    review: { id: i.reviewId, rating: i.rating, text: i.text, authorName: i.authorName },
    recipe: { id: i.recipeId, name: i.recipeName },
    hidden: i.hiddenAt !== null,
    openReports: i.openReports,
    reports: i.reports.map((r) => ({ reason: r.reason, note: r.note, date: r.dateCreated.toISOString() })),
  }));
}

export async function setReviewHidden(db: Db, reviewId: string, hidden: boolean): Promise<void> {
  if (!(await repo.setReviewHidden(db, reviewId, hidden))) throw notFound();
}

export async function dismissReviewReports(db: Db, reviewId: string): Promise<void> {
  if (!(await repo.findReview(db, reviewId))) throw notFound();
  await repo.resolveReviewReports(db, reviewId);
}

export async function removeReview(db: Db, reviewId: string): Promise<void> {
  if (!(await repo.deleteReviewById(db, reviewId))) throw notFound();
}
