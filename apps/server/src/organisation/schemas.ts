// Categories, tags, collections and favourites. Four separate concepts (P1-E04): a category is one
// filing label per recipe, tags are many, a collection is a list of recipes you saved, a favourite is a heart.
import { z } from '@hono/zod-openapi';
import { PERMISSIONS } from '@tanoor/core/households';

export const ORGANISATION_LIMITS = { names: 100, tagsPerRecipe: 20, nameLength: 60 } as const;

export const NameInput = z
  .object({ name: z.string().trim().min(1).max(ORGANISATION_LIMITS.nameLength) })
  .strict()
  .openapi('NameInput');

const shape = { id: z.uuid(), name: z.string(), recipeCount: z.number().int() };

export const Category = z.object(shape).openapi('Category');
export const Tag = z.object(shape).openapi('Tag');
/** schema.org Collection: a list of recipes. The count covers only recipes you can still read. */
export const Collection = z.object(shape).openapi('Collection');

/** One collection, with what the asker may do with it. */
export const CollectionDetail = z
  .object({ ...shape, isOwner: z.boolean(), permissionType: z.enum(PERMISSIONS) })
  .openapi('CollectionDetail');

export const Id = z.object({ id: z.uuid() });
export const CollectionRecipeParams = z.object({ id: z.uuid(), recipeId: z.uuid() });

export const LabelsInput = z
  .object({
    categoryId: z.uuid().nullable(),
    tagIds: z.array(z.uuid()).max(ORGANISATION_LIMITS.tagsPerRecipe),
  })
  .strict()
  .openapi('LabelsInput');

const Ref = z.object({ id: z.uuid(), name: z.string() });

/** What the viewer has done with a recipe. Category and tags are the owner's private labels: empty for anyone else. */
export const Organisation = z
  .object({
    category: Ref.nullable(),
    tags: z.array(Ref),
    collections: z.array(Ref),
    /** Other cooks' collections you may add this recipe to; `holds` says whether it is in there. */
    sharedCollections: z.array(Ref.extend({ ownerName: z.string(), holds: z.boolean() })),
    isFavourite: z.boolean(),
  })
  .openapi('Organisation');
