// What a backup archive may contain: strict zod schemas for the manifest and for every table's rows, so
// a restore refuses anything it does not recognise before it changes anything. Rows use the Drizzle
// property names; timestamps arrive as ISO strings and leave as Dates for the insert.

import { HOUSEHOLD_ROLES, PERMISSIONS } from '@tanoor/core/households';
import { IMPORT_FAILURES, IMPORT_STATES } from '@tanoor/core/import';
import {
  MEASUREMENTS,
  PURPOSES,
  REGISTRATIONS,
  REPORT_REASONS,
  REPORT_STATUSES,
  VISIBILITIES,
} from '@tanoor/core/instance';
import { MEAL_SLOTS } from '@tanoor/core/meal-plans';
import { MEDIA_KINDS, MEDIA_STATES } from '@tanoor/core/media';
import { ALLERGENS, DOCUMENT_FIELDS, EXPLORE_SHOWS, RESTRICTED_DIETS } from '@tanoor/core/recipes';
import { repo } from '@tanoor/db';
import { z } from 'zod';
import { Quantity, RecipeInput } from '@/recipes/schemas';
import { withStepImages } from '@/recipes/snapshot';

export const BACKUP_FORMAT = 'tanoor-backup';
export const BACKUP_FORMAT_VERSION = 1;

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const date = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
const nullableDate = date.nullable();
const id = z.guid();
const text = z.string();
const nullableText = z.string().nullable();
const int = z.int();

export const BackupManifest = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    formatVersion: z.literal(BACKUP_FORMAT_VERSION),
    createdAt: z.iso.datetime({ offset: true }),
    appVersion: z.string().max(64),
    schemaMigrations: z.int().min(0),
    tables: z
      .object(
        Object.fromEntries(
          repo.BACKUP_TABLES.map((t) => [t, z.object({ rows: z.int().min(0), sha256 }).strict()]),
        ) as Record<repo.BackupTable, z.ZodObject<{ rows: z.ZodInt; sha256: z.ZodString }, z.core.$strict>>,
      )
      .strict(),
    media: z.array(z.object({ key: z.string().max(90), bytes: z.int().min(0), sha256 }).strict()),
  })
  .strict();
export type BackupManifest = z.infer<typeof BackupManifest>;

const recipeRow = z.preprocess(
  withStepImages,
  RecipeInput.extend({
    id,
    identifier: id.nullable(),
    ownerUserId: text,
    visibility: z.enum(VISIBILITIES),
    parentRecipeId: id.nullable(),
    adaptedFromVersionId: id.nullable(),
    version: int.positive(),
    dateCreated: date,
    dateModified: date,
    datePublished: nullableDate,
    hiddenAt: nullableDate,
    // Absent from a backup made before view counts: nobody had read it yet.
    viewCount: int.default(0),
    // Derived from the document on every write; plain columns, so they are saved as they are.
    ingredientText: text,
    totalMinutes: int.nullable(),
    categoryId: id.nullable(),
    isBasedOnUrl: nullableText,
    unverifiedFields: z.array(z.enum(DOCUMENT_FIELDS as [string, ...string[]])),
    unparsedIngredientIds: z.array(text),
  }),
);

// Older versions lack fields later ones added, so a snapshot's document is checked loosely.
const snapshot = z
  .object({
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
    document: z.looseObject({
      name: text,
      recipeIngredient: z.array(z.unknown()),
      recipeInstructions: z.array(z.unknown()),
    }),
  })
  .strict();

const diet = z.array(z.enum(RESTRICTED_DIETS));
const allergens = z.array(z.enum(ALLERGENS));

const filing = z.object({ id, ownerUserId: text, name: text, dateCreated: date }).strict();

export const ROW_SCHEMAS: Record<repo.BackupTable, z.ZodType<Record<string, unknown>>> = {
  users: z
    .object({
      id: text,
      name: text,
      email: text,
      emailVerified: z.boolean(),
      image: nullableText,
      role: z.enum(['admin', 'user']),
      banned: z.boolean(),
      banReason: nullableText,
      banExpires: nullableDate,
      welcomeDone: z.boolean(),
      bio: text,
      // Absent from a backup made before creator profiles: no address, page off.
      handle: nullableText.default(null),
      profilePublic: z.boolean().default(false),
      createdAt: date,
      updatedAt: date,
    })
    .strict(),
  accounts: z
    .object({
      id: text,
      userId: text,
      accountId: text,
      providerId: text,
      accessToken: nullableText,
      refreshToken: nullableText,
      accessTokenExpiresAt: nullableDate,
      refreshTokenExpiresAt: nullableDate,
      scope: nullableText,
      idToken: nullableText,
      password: nullableText,
      createdAt: date,
      updatedAt: date,
    })
    .strict(),
  instance_settings: z
    .object({
      id: z.literal(1),
      instanceName: text,
      purpose: z.enum(PURPOSES).nullable(),
      registration: z.enum(REGISTRATIONS),
      exploreSignedOut: z.boolean(),
      reportButton: z.boolean(),
      social: z.boolean().default(false),
      defaultMeasurement: z.enum(MEASUREMENTS),
      features: z.object({ subscriptions: z.boolean() }).strict(),
      updatedAt: date,
    })
    .strict(),
  user_preferences: z
    .object({
      userId: text,
      suitableForDiet: diet,
      allergens,
      measurement: z.enum(MEASUREMENTS).nullable(),
      // Older archives predate it.
      exploreShow: z.enum(EXPLORE_SHOWS).default('everyone'),
      pantryReminderDays: z.number().int().min(0).max(14).nullable().default(null),
    })
    .strict(),
  categories: filing,
  tags: filing,
  collections: filing,
  recipe_tags: z.object({ recipeId: id, tagId: id }).strict(),
  collection_recipes: z.object({ collectionId: id, recipeId: id, dateAdded: date }).strict(),
  recipe_favourites: z.object({ userId: text, recipeId: id, dateCreated: date }).strict(),
  recipe_reports: z
    .object({
      id,
      recipeId: id,
      reporterUserId: text,
      reason: z.enum(REPORT_REASONS),
      note: nullableText,
      status: z.enum(REPORT_STATUSES),
      dateCreated: date,
      dateResolved: nullableDate,
    })
    .strict(),
  recipes: recipeRow as z.ZodType<Record<string, unknown>>,
  recipe_versions: z
    .object({
      id,
      recipeId: id,
      version: int.positive(),
      snapshot,
      changedFields: z.array(z.enum(DOCUMENT_FIELDS as [string, ...string[]])),
      editorUserId: nullableText,
      dateCreated: date,
    })
    .strict(),
  media_assets: z
    .object({
      id,
      ownerUserId: text,
      identifier: id.nullable(),
      recipeId: id.nullable(),
      state: z.enum(MEDIA_STATES),
      failure: nullableText,
      width: int,
      height: int,
      dateCreated: date,
    })
    .strict(),
  media_variants: z
    .object({
      assetId: id,
      kind: z.enum(MEDIA_KINDS),
      storageKey: z.string().max(90),
      width: int,
      height: int,
      bytes: int,
      pipelineVersion: int,
    })
    .strict(),
  cooking_notes: z.object({ userId: text, recipeId: id, text, dateModified: date }).strict(),
  recipe_imports: z
    .object({
      id,
      ownerUserId: text,
      url: text,
      state: z.enum(IMPORT_STATES),
      failure: z.enum(IMPORT_FAILURES).nullable(),
      recipeId: id.nullable(),
      dateCreated: date,
    })
    .strict(),
  households: z.object({ id, name: text, image: text.nullable(), dateCreated: date }).strict(),
  household_members: z
    .object({ householdId: id, userId: text, role: z.enum(HOUSEHOLD_ROLES), dateJoined: date })
    .strict(),
  resource_grants: z
    .object({
      id,
      householdId: id,
      recipeId: id.nullable(),
      collectionId: id.nullable(),
      shoppingListId: id.nullable(),
      permissions: z.partialRecord(z.enum(HOUSEHOLD_ROLES), z.enum(PERMISSIONS)),
      dateCreated: date,
    })
    .strict()
    .refine(
      (g) => [g.recipeId, g.collectionId, g.shoppingListId].filter((v) => v !== null).length === 1,
      'a grant names exactly one resource',
    ),
  shopping_lists: z
    .object({ id, ownerUserId: text, name: text, kind: z.enum(['list', 'pantry']), dateCreated: date })
    .strict(),
  shopping_list_items: z
    .object({
      id,
      listId: id,
      name: text,
      quantity: Quantity.nullable(),
      unitText: nullableText,
      checked: z.boolean(),
      expires: z.iso.date().nullable(),
      location: nullableText,
      description: nullableText,
      image: id.nullable(),
      dateCreated: date,
    })
    .strict(),
  meal_plan_entries: z
    .object({
      id,
      identifier: id.nullable(),
      ownerUserId: nullableText,
      householdId: id.nullable(),
      createdByUserId: nullableText,
      startDate: z.iso.date(),
      startTime: z.iso.time(),
      mealSlot: z.enum(MEAL_SLOTS),
      recipeId: id.nullable(),
      name: text,
      recipeYield: z.number().nullable(),
      description: nullableText,
      version: int.positive(),
      dateCreated: date,
      dateModified: date,
    })
    .strict()
    .refine((m) => (m.ownerUserId === null) !== (m.householdId === null), 'a meal is on exactly one plan'),
  meal_plan_settings: z
    .object({
      userId: text,
      slots: z.array(z.object({ slot: z.enum(MEAL_SLOTS), time: text, shown: z.boolean() }).strict()),
    })
    .strict(),
  meal_plan_caldav: z.object({ entryId: id, uid: text, extra: nullableText }).strict(),
  calendar_settings: z.object({ userId: text, timeZone: text }).strict(),
  user_follows: z.object({ userId: text, followsUserId: text, dateCreated: date }).strict(),
  user_blocks: z.object({ userId: text, blocksUserId: text, dateCreated: date }).strict(),
  recipe_comments: z
    .object({
      id,
      recipeId: id,
      authorUserId: text,
      parentCommentId: id.nullable(),
      text,
      dateCreated: date,
      hiddenAt: date.nullable(),
    })
    .strict(),
  comment_votes: z.object({ commentId: id, userId: text, value: z.union([z.literal(1), z.literal(-1)]) }).strict(),
  recipe_votes: z.object({ recipeId: id, userId: text, value: z.union([z.literal(1), z.literal(-1)]) }).strict(),
  recipe_reviews: z
    .object({
      id,
      recipeId: id,
      authorUserId: text,
      rating: z.int().min(1).max(5),
      text: nullableText,
      dateCreated: date,
      dateModified: date,
      hiddenAt: date.nullable(),
    })
    .strict(),
  review_reports: z
    .object({
      id,
      reviewId: id,
      reporterUserId: text,
      reason: z.enum(REPORT_REASONS),
      note: nullableText,
      status: z.enum(REPORT_STATUSES),
      dateCreated: date,
      dateResolved: date.nullable(),
    })
    .strict(),
  comment_reports: z
    .object({
      id,
      commentId: id,
      reporterUserId: text,
      reason: z.enum(REPORT_REASONS),
      note: nullableText,
      status: z.enum(REPORT_STATUSES),
      dateCreated: date,
      dateResolved: date.nullable(),
    })
    .strict(),
};
