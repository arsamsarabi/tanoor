import { z } from '@hono/zod-openapi';

/** One recipe in the tree. schema.org `isBasedOn` is `parentId`: the nearest readable recipe it was adapted from. */
export const FamilyNode = z
  .object({
    id: z.uuid(),
    name: z.string(),
    author: z.object({ name: z.string(), handle: z.string().nullable() }),
    parentId: z.uuid().nullable(),
    relation: z.enum(['ancestor', 'self', 'adaptation']),
  })
  .openapi('FamilyNode');

export const Family = z
  .object({
    /** Ancestors from the top down, then the recipe itself, then its adaptations breadth first. */
    nodes: z.array(FamilyNode),
    /** More readable recipes exist than one response carries. */
    truncated: z.boolean(),
  })
  .openapi('Family');
