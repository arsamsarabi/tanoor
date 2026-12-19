// Recipes, their version history and each user's dietary preferences (ADR-008).
// Columns map one-to-one onto the RecipeDocument fields in packages/core/src/recipes/document.ts.
import { MEASUREMENTS, VISIBILITIES } from '@tanoor/core/instance';
import {
  ALLERGENS,
  DIFFICULTIES,
  EXPLORE_SHOWS,
  RESTRICTED_DIETS,
  type RecipeDocument,
  type RecipeSnapshot,
} from '@tanoor/core/recipes';
import { type SQL, sql } from 'drizzle-orm';
import {
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { categories } from './organisation';

const list = (values: readonly string[]): SQL => sql.raw(`ARRAY[${values.map((v) => `'${v}'`).join(',')}]::text[]`);

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

export const recipes = pgTable(
  'recipes',
  {
    id: uuid('id').primaryKey(),
    // schema.org identifier: the id an imported recipe had where it was first made; null when made here.
    identifier: uuid('identifier'),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    /** Media id of the cover. */
    image: text('image'),
    gallery: text('gallery').array().$type<RecipeDocument['gallery']>().notNull().default(sql`'{}'::text[]`),
    recipeIngredient: jsonb('recipe_ingredient').$type<RecipeDocument['recipeIngredient']>().notNull(),
    recipeInstructions: jsonb('recipe_instructions').$type<RecipeDocument['recipeInstructions']>().notNull(),
    recipeYield: jsonb('recipe_yield').$type<RecipeDocument['recipeYield']>(),
    prepTime: text('prep_time'),
    cookTime: text('cook_time'),
    totalTime: text('total_time'),
    recipeCuisine: text('recipe_cuisine'),
    suitableForDiet: text('suitable_for_diet').array().$type<RecipeDocument['suitableForDiet']>().notNull(),
    allergens: text('allergens').array().$type<RecipeDocument['allergens']>().notNull(),
    difficulty: text('difficulty', { enum: DIFFICULTIES }),
    notes: text('notes'),
    citation: text('citation'),
    additionalProperty: jsonb('additional_property').$type<RecipeDocument['additionalProperty']>().notNull(),
    // Extension: schema.org has no visibility term.
    visibility: text('visibility', { enum: VISIBILITIES }).notNull().default('private'),
    // Lineage (schema.org isBasedOn). No foreign keys: the link outlives a deleted original.
    parentRecipeId: uuid('parent_recipe_id'),
    adaptedFromVersionId: uuid('adapted_from_version_id'),
    // Extension: schema.org has no version history; the number of the latest recipe_versions row.
    version: integer('version').notNull().default(1),
    // schema.org isBasedOn (URL form): the web page or video an imported recipe came from.
    isBasedOnUrl: text('is_based_on_url'),
    // Extension: schema.org has no review state. What an import filled in and the owner hasn't checked.
    unverifiedFields: text('unverified_fields')
      .array()
      .$type<(keyof RecipeDocument)[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    unparsedIngredientIds: text('unparsed_ingredient_ids').array().notNull().default(sql`'{}'::text[]`),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    dateModified: timestamp('date_modified', { withTimezone: true }).notNull().defaultNow(),
    datePublished: timestamp('date_published', { withTimezone: true }),
    // Extension: schema.org has no moderation term. Set when an admin hides the recipe; only its owner can read it then.
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    // Extension: schema.org has no view term. Real views of a shared recipe by someone other than its owner, once per visitor per day.
    viewCount: integer('view_count').notNull().default(0),
    // Derived from the document by the service on every write, so search needs no JSON digging.
    ingredientText: text('ingredient_text').notNull().default(''),
    totalMinutes: integer('total_minutes'),
    // Extension: the owner's private category (see organisation.ts); set null when it is deleted.
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    // Full-text vector: name (A), description (B), ingredient names (C). 'simple' keeps every language usable.
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce(name, '')), 'A') || setweight(to_tsvector('simple', coalesce(description, '')), 'B') || setweight(to_tsvector('simple', coalesce(ingredient_text, '')), 'C')`,
    ),
  },
  (t) => [
    index('recipes_owner_modified_idx').on(t.ownerUserId, t.dateModified),
    uniqueIndex('recipes_owner_identifier_idx').on(t.ownerUserId, t.identifier),
    index('recipes_suitable_for_diet_idx').using('gin', t.suitableForDiet),
    index('recipes_allergens_idx').using('gin', t.allergens),
    index('recipes_search_idx').using('gin', t.searchVector),
    // Explore: Public recipes only, newest and recently updated first.
    index('recipes_public_published_idx')
      .on(sql`${t.datePublished} desc`, sql`${t.id} desc`)
      .where(sql`${t.visibility} = 'public'`),
    index('recipes_public_modified_idx')
      .on(sql`${t.dateModified} desc`, sql`${t.id} desc`)
      .where(sql`${t.visibility} = 'public'`),
    index('recipes_parent_idx').on(t.parentRecipeId),
    index('recipes_category_idx').on(t.categoryId),
    check('recipes_suitable_for_diet_vocab', sql`${t.suitableForDiet} <@ ${list(RESTRICTED_DIETS)}`),
    check('recipes_allergens_vocab', sql`${t.allergens} <@ ${list(ALLERGENS)}`),
  ],
);

/**
 * Who has already been counted for a recipe today, so one visitor is one view a day. `visitor` is a keyed hash of
 * the day and the account or address, never the address itself, so it cannot be followed from one day to the next.
 * Rows older than a day are deleted; a backup does not carry them.
 */
export const recipeViewVisitors = pgTable(
  'recipe_view_visitors',
  {
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    visitor: text('visitor').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.visitor, t.day] }), index('recipe_view_visitors_day_idx').on(t.day)],
);

/** Append-only: a trigger (migration 0002) refuses UPDATE. */
export const recipeVersions = pgTable(
  'recipe_versions',
  {
    id: uuid('id').primaryKey(),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    snapshot: jsonb('snapshot').$type<RecipeSnapshot>().notNull(),
    changedFields: text('changed_fields').array().$type<(keyof RecipeDocument)[]>().notNull(),
    editorUserId: text('editor_user_id').references(() => users.id, { onDelete: 'set null' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('recipe_versions_recipe_version_unique').on(t.recipeId, t.version)],
);

export const userPreferences = pgTable(
  'user_preferences',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    suitableForDiet: text('suitable_for_diet').array().$type<RecipeDocument['suitableForDiet']>().notNull(),
    allergens: text('allergens').array().$type<RecipeDocument['allergens']>().notNull(),
    /** Extension: how this cook wants quantities shown; null follows the instance default. */
    measurement: text('measurement', { enum: MEASUREMENTS }),
    /** Extension: Explore's Show filter, saved per person (schema.org has no term for a list preference). */
    exploreShow: text('explore_show', { enum: EXPLORE_SHOWS }).notNull().default('everyone'),
    /** Extension: email and badge pantry items this many days before they expire; null is off (the default). */
    pantryReminderDays: smallint('pantry_reminder_days'),
  },
  (t) => [
    check(
      'user_preferences_measurement_vocab',
      sql`${t.measurement} is null or ${t.measurement} in ('metric','imperial','as_authored')`,
    ),
    check('user_preferences_explore_show_vocab', sql`${t.exploreShow} = any(${list(EXPLORE_SHOWS)})`),
    check('user_preferences_pantry_reminder_days', sql`${t.pantryReminderDays} between 0 and 14`),
    check('user_preferences_suitable_for_diet_vocab', sql`${t.suitableForDiet} <@ ${list(RESTRICTED_DIETS)}`),
    check('user_preferences_allergens_vocab', sql`${t.allergens} <@ ${list(ALLERGENS)}`),
  ],
);
