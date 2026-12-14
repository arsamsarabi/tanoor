// Recipe rows. Thin data access: who may read or change a recipe is the server service's rule.

import {
  type Allergen,
  type RecipeDocument,
  type RestrictedDiet,
  searchColumnsOf,
  toSnapshot,
} from '@tanoor/core/recipes';
import { and, arrayContains, arrayOverlaps, desc, eq, not } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipes } from '../schema';
import { insertVersion } from './versions';

export type RecipeRow = typeof recipes.$inferSelect;
export type NewRecipe = typeof recipes.$inferInsert;
export type RecipeChanges = Partial<Omit<NewRecipe, 'id' | 'ownerUserId'>>;

export async function insertRecipe(db: Executor, values: NewRecipe): Promise<RecipeRow> {
  const [row] = await db.insert(recipes).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  return row;
}

/** Where a new recipe came from: the recipe it adapts, or the address it was imported from. */
export type RecipeOrigin = Partial<
  Pick<
    NewRecipe,
    'parentRecipeId' | 'adaptedFromVersionId' | 'isBasedOnUrl' | 'unverifiedFields' | 'unparsedIngredientIds'
  >
>;

/** Inserts a Private recipe and its version 1. Call inside a transaction. */
export async function insertRecipeWithHistory(
  tx: Executor,
  ownerUserId: string,
  document: RecipeDocument,
  origin: RecipeOrigin = {},
): Promise<RecipeRow> {
  const row = await insertRecipe(tx, {
    id: crypto.randomUUID(),
    ownerUserId,
    ...document,
    ...searchColumnsOf(document),
    ...origin,
  });
  await insertVersion(tx, {
    id: crypto.randomUUID(),
    recipeId: row.id,
    version: 1,
    snapshot: toSnapshot(document),
    changedFields: [],
    editorUserId: ownerUserId,
  });
  return row;
}

export async function findRecipe(db: Executor, id: string): Promise<RecipeRow | undefined> {
  return (await db.select().from(recipes).where(eq(recipes.id, id)))[0];
}

/** Reads the row and holds it (`FOR UPDATE`) until the transaction ends, so two edits can't both start from one version. */
export async function lockRecipe(db: Executor, id: string): Promise<RecipeRow | undefined> {
  return (await db.select().from(recipes).where(eq(recipes.id, id)).for('update'))[0];
}

/** Only the owner's row changes; undefined when there is no such recipe for that owner. */
export async function updateRecipe(
  db: Executor,
  id: string,
  ownerUserId: string,
  values: RecipeChanges,
): Promise<RecipeRow | undefined> {
  const [row] = await db
    .update(recipes)
    .set(values)
    .where(and(eq(recipes.id, id), eq(recipes.ownerUserId, ownerUserId)))
    .returning();
  return row;
}

export interface RecipeFilter {
  /** Keeps recipes suitable for all of these. */
  diet?: readonly RestrictedDiet[];
  /** Keeps recipes containing none of these. */
  allergenFree?: readonly Allergen[];
}

/** Every recipe the user owns: what a re-import matches against. */
export function listOwnRecipes(db: Executor, ownerUserId: string): Promise<RecipeRow[]> {
  return db.select().from(recipes).where(eq(recipes.ownerUserId, ownerUserId));
}

/** The owner's recipes, most recently changed first. */
export async function listRecipesByOwner(
  db: Executor,
  ownerUserId: string,
  filter: RecipeFilter = {},
): Promise<RecipeRow[]> {
  return db
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.ownerUserId, ownerUserId),
        filter.diet?.length ? arrayContains(recipes.suitableForDiet, [...filter.diet]) : undefined,
        filter.allergenFree?.length ? not(arrayOverlaps(recipes.allergens, [...filter.allergenFree])) : undefined,
      ),
    )
    .orderBy(desc(recipes.dateModified), desc(recipes.id))
    .limit(50);
}

/** Owner only; the recipe's versions go with it. True when a row was deleted. */
export async function deleteRecipe(db: Executor, id: string, ownerUserId: string): Promise<boolean> {
  const gone = await db
    .delete(recipes)
    .where(and(eq(recipes.id, id), eq(recipes.ownerUserId, ownerUserId)))
    .returning({ id: recipes.id });
  return gone.length > 0;
}
