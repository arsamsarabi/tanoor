// Shopping lists, after schema.org ItemList: a named list whose itemListElement are the things to buy.
import type { Quantity } from '@tanoor/core/recipes';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { mediaAssets } from './media';

export const shoppingLists = pgTable(
  'shopping_lists',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Extension on ItemList: a pantry lists what you already have, not what to buy. */
    kind: text('kind', { enum: ['list', 'pantry'] })
      .notNull()
      .default('list'),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('shopping_lists_owner_idx').on(t.ownerUserId),
    check('shopping_lists_kind', sql`${t.kind} in ('list', 'pantry')`),
    uniqueIndex('shopping_lists_pantry_idx').on(t.ownerUserId).where(sql`${t.kind} = 'pantry'`),
  ],
);

export const shoppingListItems = pgTable(
  'shopping_list_items',
  {
    id: uuid('id').primaryKey(),
    listId: uuid('list_id')
      .notNull()
      .references(() => shoppingLists.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** As on a recipe's ingredient lines. */
    quantity: jsonb('quantity').$type<Quantity>(),
    unitText: text('unit_text'),
    /** Extension: schema.org has no term for an item already bought. */
    checked: boolean('checked').notNull().default(false),
    // The rest is for pantry items only. `expires`, `location`, `description` (the notes) and `image` are
    // schema.org property names.
    expires: date('expires'),
    /** `fridge`, `freezer`, `cupboard` or the cook's own words. */
    location: text('location'),
    description: text('description'),
    image: uuid('image').references(() => mediaAssets.id, { onDelete: 'set null' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('shopping_list_items_list_idx').on(t.listId),
    index('shopping_list_items_image_idx').on(t.image).where(sql`${t.image} is not null`),
  ],
);

/**
 * Which pantry item's expiry was already mailed to whom, so the daily digest never repeats it. Operational, like
 * api_token_usage: not in backups (a restore may re-mail one digest). A new date on the item is a new row.
 */
export const pantryReminderSent = pgTable(
  'pantry_reminder_sent',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => shoppingListItems.id, { onDelete: 'cascade' }),
    expires: date('expires').notNull(),
    dateSent: timestamp('date_sent', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId, t.expires] })],
);
