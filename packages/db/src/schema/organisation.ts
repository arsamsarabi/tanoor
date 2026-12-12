// How a cook files recipes: categories, tags, collections and favourites. Four separate concepts.
// schema.org's nearest terms are recipeCategory, keywords and Collection; these are the owner's private
// filing, so none of them is part of the recipe document, its versions or its JSON-LD.
import { sql } from 'drizzle-orm';
import { index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { recipes } from './recipes';

const owner = (): ReturnType<typeof text> =>
  text('owner_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

/** Names are unique per user, ignoring case. */
export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: owner(),
    name: text('name').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('categories_owner_name_idx').on(t.ownerUserId, sql`lower(${t.name})`)],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: owner(),
    name: text('name').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('tags_owner_name_idx').on(t.ownerUserId, sql`lower(${t.name})`)],
);

export const recipeTags = pgTable(
  'recipe_tags',
  {
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.tagId] }), index('recipe_tags_tag_idx').on(t.tagId)],
);

export const collections = pgTable(
  'collections',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: owner(),
    name: text('name').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('collections_owner_name_idx').on(t.ownerUserId, sql`lower(${t.name})`)],
);

/** Any recipe the owner can read may be saved here; it is a link, never a copy. */
export const collectionRecipes = pgTable(
  'collection_recipes',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    dateAdded: timestamp('date_added', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.recipeId] }), index('collection_recipes_recipe_idx').on(t.recipeId)],
);

export const recipeFavourites = pgTable(
  'recipe_favourites',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.recipeId] }), index('recipe_favourites_recipe_idx').on(t.recipeId)],
);
