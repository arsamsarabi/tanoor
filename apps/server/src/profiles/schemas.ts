// What a visitor sees of a cook: the page's owner, never their email or account details.
import { z } from '@hono/zod-openapi';

export const PublicProfile = z
  .object({
    handle: z.string(),
    name: z.string(),
    bio: z.string(),
    /** A media id; null shows initials. */
    image: z.string().nullable(),
    /** You, in relation to this cook; null when signed out. */
    viewer: z.object({ self: z.boolean(), following: z.boolean(), blocked: z.boolean() }).nullable(),
  })
  .openapi('PublicProfile');

export const HandleParam = z.object({ handle: z.string().min(1).max(60) });

export const ProfileRecipesQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(48).default(24),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();
