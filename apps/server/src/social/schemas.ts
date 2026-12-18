import { z } from '@hono/zod-openapi';

export const FollowTarget = z
  .object({ handle: z.string().min(1).max(60) })
  .strict()
  .openapi('FollowTarget');

/** A cook to block: by the address of their public page, or by id from your list of followers. Exactly one. */
export const BlockTarget = z
  .object({ handle: z.string().min(1).max(60), userId: z.string().min(1).max(100) })
  .partial()
  .strict()
  .refine((t) => (t.handle === undefined) !== (t.userId === undefined), 'Give a handle or a userId, not both.')
  .openapi('BlockTarget');

export const FollowHandle = z.object({ handle: z.string().min(1).max(60) });
export const BlockedId = z.object({ id: z.string().min(1).max(100) });

export const Social = z
  .object({
    /** Cooks you follow, by public page. */
    following: z.array(z.object({ handle: z.string(), name: z.string() })),
    /** How many cooks follow you. */
    followerCount: z.int().min(0),
    /** The newest 100 of them, so you can block one. */
    followers: z.array(z.object({ id: z.string(), name: z.string() })),
    /** Cooks you blocked. A block hides nothing public; it ends follows and stops new ones either way. */
    blocked: z.array(z.object({ id: z.string(), name: z.string() })),
  })
  .openapi('Social');
