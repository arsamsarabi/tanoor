// Recipe imports (P2-E00): one row per address a cook asked for, moved pending → processing → ready | failed
// by the worker. The recipe it made is linked until that recipe is deleted.
import { IMPORT_FAILURES, IMPORT_STATES } from '@tanoor/core/import';
import { type SQL, sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { recipes } from './recipes';

const oneOf = (values: readonly string[]): SQL => sql.raw(`(${values.map((v) => `'${v}'`).join(',')})`);

export const recipeImports = pgTable(
  'recipe_imports',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    state: text('state', { enum: IMPORT_STATES }).notNull().default('pending'),
    failure: text('failure', { enum: IMPORT_FAILURES }),
    recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
    dateCreated: timestamp('date_created', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('recipe_imports_owner_idx').on(t.ownerUserId, t.dateCreated),
    check('recipe_imports_state_vocab', sql`${t.state} in ${oneOf(IMPORT_STATES)}`),
    check('recipe_imports_failure_vocab', sql`${t.failure} is null or ${t.failure} in ${oneOf(IMPORT_FAILURES)}`),
  ],
);
