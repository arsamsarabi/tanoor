// Shopping lists: schema.org ItemList and its items. An item's amount is the recipe Quantity.
import { z } from '@hono/zod-openapi';
import { PANTRY_PLACES } from '@tanoor/core/shopping';
import { MEAL_PLAN_LIMITS, MealDay } from '@/meal-plan/schemas';
import { Quantity } from '@/recipes/schemas';

export const SHOPPING_LIMITS = {
  lists: 50,
  items: 500,
  listName: 80,
  itemName: 200,
  unitText: 40,
  location: 40,
  description: 1000,
} as const;

const listName = z.string().trim().min(1).max(SHOPPING_LIMITS.listName);
const itemName = z.string().trim().min(1).max(SHOPPING_LIMITS.itemName);
/** Blank means no unit. */
const unitText = z
  .string()
  .trim()
  .max(SHOPPING_LIMITS.unitText)
  .transform((s) => s || null)
  .nullable();

/** Blank means none; a preset typed by hand is the preset. */
const location = z
  .string()
  .trim()
  .max(SHOPPING_LIMITS.location)
  .transform((s) => PANTRY_PLACES.find((p) => p === s.toLowerCase()) ?? (s || null))
  .nullable();
const description = z
  .string()
  .trim()
  .max(SHOPPING_LIMITS.description)
  .transform((s) => s || null)
  .nullable();
/** For pantry items only; a shopping list refuses them. */
const pantryFields = {
  expires: z.iso.date().nullable().optional(),
  location: location.optional(),
  description: description.optional(),
  /** A photo you uploaded and have not used elsewhere. */
  image: z.uuid().nullable().optional(),
};

export const ShoppingListInput = z.object({ name: listName }).strict().openapi('ShoppingListInput');

export const ShoppingItemInput = z
  .object({
    name: itemName,
    quantity: Quantity.nullable().optional(),
    unitText: unitText.optional(),
    ...pantryFields,
  })
  .strict()
  .openapi('ShoppingItemInput');

export const ShoppingItemPatch = z
  .object({
    name: itemName.optional(),
    quantity: Quantity.nullable().optional(),
    unitText: unitText.optional(),
    checked: z.boolean().optional(),
    ...pantryFields,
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
    expires: z.iso.date().nullable(),
    location: z.string().nullable(),
    description: z.string().nullable(),
    image: z.uuid().nullable(),
    /** Already in a pantry you can see; never true on a pantry or a ticked item. */
    onHand: z.boolean(),
    /** The latest expiry among what matches; null when any match has none. */
    onHandExpires: z.iso.date().nullable(),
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

export const ShoppingFromPlanInput = z
  .object({
    name: listName,
    from: MealDay,
    to: MealDay,
    /** A household's plan only, or null for your own only; left out, every meal you see. */
    householdId: z.uuid().nullable().optional(),
  })
  .strict()
  .refine((r) => r.from <= r.to, 'from is after to.')
  .refine(
    (r) => Date.parse(r.to) - Date.parse(r.from) < MEAL_PLAN_LIMITS.rangeDays * 86_400_000,
    `Ask for at most ${MEAL_PLAN_LIMITS.rangeDays} days.`,
  )
  .openapi('ShoppingFromPlanInput');

const line = z.object({ name: z.string(), quantity: Quantity.nullable(), unitText: z.string().nullable() });

export const ShoppingFromPlan = z
  .object({
    /** Null when there was nothing to put on a list, so none was made. */
    listId: z.uuid().nullable(),
    itemCount: z.number().int(),
    /** Left off because a pantry you can see has them; `expires` as an item's `onHandExpires`. */
    onHand: z.array(line.extend({ expires: z.iso.date().nullable() })),
    /** Left off because the recipe marks them optional. */
    optional: z.array(line),
    /** Meals that added nothing: no recipe you can open, or one without ingredients. */
    withoutIngredients: z.array(z.object({ name: z.string(), startDate: z.string() })),
  })
  .openapi('ShoppingFromPlan');

export const ListId = z.object({ id: z.uuid() });
export const ItemParams = z.object({ id: z.uuid(), itemId: z.uuid() });

/** The viewer's own date: the server never judges what day it is for them. */
export const ExpiringQuery = z.object({ today: z.iso.date() }).openapi('ExpiringQuery');

export const ExpiringItem = z
  .object({
    id: z.uuid(),
    /** The pantry holding it, for the link to its owner's list. */
    listId: z.uuid(),
    name: z.string(),
    /** schema.org `expires`: an ISO date, before `today` when it is already past. */
    expires: z.iso.date(),
    location: z.string().nullable(),
    ownerName: z.string(),
    isOwn: z.boolean(),
  })
  .openapi('ExpiringItem');

export const Expiring = z
  .object({
    /** Your reminder lead time, or the 3-day default while reminders are off. */
    days: z.number().int(),
    items: z.array(ExpiringItem),
  })
  .openapi('Expiring');
