// Planned meals. schema.org has no meal-plan type: an entry borrows Event's names (name, startDate, startTime,
// description, workFeatured for the recipe) and Recipe's recipeYield. `id` and `version` can serve as a
// calendar event's UID and ETag.
import { MEAL_SLOTS, type MealSlotSetting } from '@tanoor/core/meal-plans';
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  time,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { households } from './households';
import { recipes } from './recipes';

export const mealPlanEntries = pgTable(
  'meal_plan_entries',
  {
    id: uuid('id').primaryKey(),
    // schema.org identifier: the id an imported meal had where it was first planned; null when made here.
    identifier: uuid('identifier'),
    /** Set for a personal meal; a household's meal has `householdId` instead. */
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id').references(() => households.id, { onDelete: 'cascade' }),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    /** Local time: a meal is at seven wherever the calendar is read. */
    startTime: time('start_time').notNull(),
    /** Extension: which meal of the day. */
    mealSlot: text('meal_slot', { enum: MEAL_SLOTS }).notNull(),
    recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
    /** The recipe's name when planned, or free text, or the cook's own label. */
    name: text('name').notNull(),
    recipeYield: doublePrecision('recipe_yield'),
    description: text('description'),
    version: integer('version').notNull().default(1),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
    dateModified: timestamp('date_modified', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('meal_plan_entries_one_plan', sql`num_nonnulls(${t.ownerUserId}, ${t.householdId}) = 1`),
    index('meal_plan_entries_owner_idx').on(t.ownerUserId, t.startDate),
    index('meal_plan_entries_household_idx').on(t.householdId, t.startDate),
    index('meal_plan_entries_creator_idx').on(t.createdByUserId, t.dateCreated),
    index('meal_plan_entries_recipe_idx').on(t.recipeId),
  ],
);

/** Which meals a cook's planner offers, and their times. No row means the defaults. */
export const mealPlanSettings = pgTable('meal_plan_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  slots: jsonb('slots').$type<MealSlotSetting[]>().notNull(),
});
