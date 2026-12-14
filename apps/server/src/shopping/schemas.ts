// Shopping lists: schema.org ItemList and its items. An item's amount is the recipe Quantity.
import { z } from '@hono/zod-openapi';
import { Quantity } from '@/recipes/schemas';

export const SHOPPING_LIMITS = { lists: 50, items: 500, listName: 80, itemName: 200, unitText: 40 } as const;

const listName = z.string().trim().min(1).max(SHOPPING_LIMITS.listName);
const itemName = z.string().trim().min(1).max(SHOPPING_LIMITS.itemName);
/** Blank means no unit. */
const unitText = z
  .string()
  .trim()
  .max(SHOPPING_LIMITS.unitText)
  .transform((s) => s || null)
  .nullable();

export const ShoppingListInput = z.object({ name: listName }).strict().openapi('ShoppingListInput');

export const ShoppingItemInput = z
  .object({ name: itemName, quantity: Quantity.nullable().optional(), unitText: unitText.optional() })
  .strict()
  .openapi('ShoppingItemInput');

export const ShoppingItemPatch = z
  .object({
    name: itemName.optional(),
    quantity: Quantity.nullable().optional(),
    unitText: unitText.optional(),
    checked: z.boolean().optional(),
  })
  .strict()
  .refine((p) => Object.keys(p).length > 0, 'Nothing to change.')
  .openapi('ShoppingItemPatch');

export const ShoppingItem = z
  .object({
    id: z.uuid(),
    name: z.string(),
    quantity: Quantity.nullable(),
    unitText: z.string().nullable(),
    checked: z.boolean(),
    /** Already in a pantry you can see; never true on a pantry or a ticked item. */
    onHand: z.boolean(),
  })
  .openapi('ShoppingItem');

const head = {
  id: z.uuid(),
  name: z.string(),
  /** Extension on ItemList: a pantry lists what you already have. */
  kind: z.enum(['list', 'pantry']),
  dateCreated: z.iso.datetime(),
  /** False for a list someone shared with you through a household; only its owner renames, deletes or shares it. */
  isOwner: z.boolean(),
  ownerName: z.string(),
};

export const ShoppingListSummary = z
  .object({ ...head, itemCount: z.number().int(), uncheckedCount: z.number().int() })
  .openapi('ShoppingListSummary');

export const ShoppingList = z
  .object({ ...head, canEdit: z.boolean(), itemListElement: z.array(ShoppingItem) })
  .openapi('ShoppingList');

export const ListId = z.object({ id: z.uuid() });
export const ItemParams = z.object({ id: z.uuid(), itemId: z.uuid() });
