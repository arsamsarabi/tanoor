// Media assets and their stored files (ARCH §7.6). An asset belongs to its uploader and attaches to one
// recipe on the first save that names it. Deleting the recipe detaches it, and the daily sweep removes
// unattached assets and their files.
import { MEDIA_KINDS, MEDIA_STATES } from '@tanoor/core/media';
import { type SQL, sql } from 'drizzle-orm';
import { check, index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { recipes } from './recipes';

const oneOf = (values: readonly string[]): SQL => sql.raw(`(${values.map((v) => `'${v}'`).join(',')})`);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // schema.org identifier: as on recipes, so a re-import knows a photo it already brought.
    identifier: uuid('identifier'),
    recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
    state: text('state', { enum: MEDIA_STATES }).notNull().default('pending'),
    /** Why processing failed, for the owner. */
    failure: text('failure'),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('media_assets_recipe_idx').on(t.recipeId),
    index('media_assets_owner_idx').on(t.ownerUserId),
    index('media_assets_unattached_idx').on(t.dateCreated).where(sql`${t.recipeId} is null`),
    check('media_assets_state_vocab', sql`${t.state} in ${oneOf(MEDIA_STATES)}`),
  ],
);

export const mediaVariants = pgTable(
  'media_variants',
  {
    assetId: uuid('asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: MEDIA_KINDS }).notNull(),
    storageKey: text('storage_key').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    pipelineVersion: integer('pipeline_version').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.assetId, t.kind] }),
    check('media_variants_kind_vocab', sql`${t.kind} in ${oneOf(MEDIA_KINDS)}`),
  ],
);
