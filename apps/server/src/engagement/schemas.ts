import { z } from '@hono/zod-openapi';
import { COMMENT_MAX } from '@tanoor/core/instance';

const Vote = z.union([z.literal(1), z.literal(-1), z.literal(0)]);

const CommentBase = z.object({
  id: z.uuid(),
  text: z.string(),
  author: z.object({ name: z.string(), handle: z.string().nullable() }),
  /** You wrote it. */
  mine: z.boolean(),
  /** The recipe's owner wrote it. */
  byOwner: z.boolean(),
  dateCreated: z.iso.datetime(),
  upvoteCount: z.int(),
  downvoteCount: z.int(),
  /** Your vote: 1, -1 or 0. */
  myVote: Vote,
  /** An admin hid it; only its author is shown that. */
  hidden: z.boolean(),
  /** You wrote it, or own the recipe, or are the admin. */
  canDelete: z.boolean(),
});

const Reply = CommentBase.openapi('Reply');
export const Comment = CommentBase.extend({ replies: z.array(Reply) }).openapi('Comment');

export const Engagement = z
  .object({
    upvoteCount: z.int(),
    downvoteCount: z.int(),
    myVote: Vote,
    /** You may comment and vote here: signed in, and no block between you and the recipe's owner. */
    canEngage: z.boolean(),
    /** Top-level comments newest first, each with its replies oldest first. */
    comments: z.array(Comment),
  })
  .openapi('Engagement');

export const NewComment = z
  .object({ text: z.string().trim().min(1).max(COMMENT_MAX), parentId: z.uuid().nullable().default(null) })
  .strict()
  .openapi('NewComment');

export const VoteBody = z.object({ value: Vote }).strict().openapi('VoteBody');

export const CommentModerationItem = z
  .object({
    comment: z.object({ id: z.uuid(), text: z.string(), authorName: z.string() }),
    recipe: z.object({ id: z.uuid(), name: z.string() }),
    hidden: z.boolean(),
    openReports: z.int(),
    reports: z.array(
      z.object({
        reason: z.enum(['spam', 'offensive', 'copyright', 'other']),
        note: z.string().nullable(),
        date: z.iso.datetime(),
      }),
    ),
  })
  .openapi('CommentModerationItem');
