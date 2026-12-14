// Households, their members, their invites and what is shared with them. A household is a schema.org
// Organization, a membership an OrganizationRole, a grant a DigitalDocumentPermission.
import { HOUSEHOLD_ROLES, type PermissionOverrides } from '@tanoor/core/households';
import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { collections } from './organisation';
import { recipes } from './recipes';
import { shoppingLists } from './shopping';

export const households = pgTable('households', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  /** A media asset id: the household's picture, readable by its members. */
  image: text('image'),
  dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
});

export const householdMembers = pgTable(
  'household_members',
  {
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: HOUSEHOLD_ROLES }).notNull(),
    dateJoined: timestamp('date_joined', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.userId] }), index('household_members_user_idx').on(t.userId)],
);

/** Only the code's SHA-256 is stored; the code is shown, or emailed, once. */
export const householdInvites = pgTable(
  'household_invites',
  {
    id: uuid('id').primaryKey(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: HOUSEHOLD_ROLES }).notNull(),
    /** Where the link was emailed; null for a code handed over by the inviter. */
    email: text('email'),
    codeHash: text('code_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    usedBy: text('used_by').references(() => users.id, { onDelete: 'set null' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('household_invites_household_idx').on(t.householdId)],
);

/**
 * One row shares one resource with one household: one nullable column per shareable type, so deleting the
 * resource deletes its grants. The owner is the resource's owner; nobody else's grant exists.
 */
export const resourceGrants = pgTable(
  'resource_grants',
  {
    id: uuid('id').primaryKey(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id').references(() => collections.id, { onDelete: 'cascade' }),
    shoppingListId: uuid('shopping_list_id').references(() => shoppingLists.id, { onDelete: 'cascade' }),
    /** Per-role overrides of the role defaults (core `permissionFor`). */
    permissions: jsonb('permissions').$type<PermissionOverrides>().notNull().default({}),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('resource_grants_one_resource', sql`num_nonnulls(${t.recipeId}, ${t.collectionId}, ${t.shoppingListId}) = 1`),
    uniqueIndex('resource_grants_recipe_idx').on(t.recipeId, t.householdId),
    uniqueIndex('resource_grants_collection_idx').on(t.collectionId, t.householdId),
    uniqueIndex('resource_grants_shopping_list_idx').on(t.shoppingListId, t.householdId),
    index('resource_grants_household_idx').on(t.householdId),
  ],
);
