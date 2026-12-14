// Shopping lists, after schema.org ItemList: a named list whose itemListElement are the things to buy.
import type { Quantity } from '@tanoor/core/recipes';
import { boolean, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const shoppingLists = pgTable(
  'shopping_lists',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('shopping_lists_owner_idx').on(t.ownerUserId)],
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
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('shopping_list_items_list_idx').on(t.listId)],
);
