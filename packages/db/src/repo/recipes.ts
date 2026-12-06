// Recipe rows. Thin data access: who may read or change a recipe is the server service's rule.
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipes } from '../schema';

export type RecipeRow = typeof recipes.$inferSelect;
export type NewRecipe = typeof recipes.$inferInsert;
export type RecipeChanges = Partial<Omit<NewRecipe, 'id' | 'ownerUserId'>>;

export async function insertRecipe(db: Executor, values: NewRecipe): Promise<RecipeRow> {
  const [row] = await db.insert(recipes).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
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
  diet?: readonly string[];
  /** Keeps recipes containing none of these. */
  allergenFree?: readonly string[];
}

/** The owner's recipes, most recently changed first. */
export async function listRecipesByOwner(
  db: Executor,
  ownerUserId: string,
  filter: RecipeFilter = {},
  limit = 50,
): Promise<RecipeRow[]> {
  return db
    .select()
    .from(recipes)
    .where(
      and(
        eq(recipes.ownerUserId, ownerUserId),
        filter.diet?.length
          ? sql`${recipes.suitableForDiet} @> ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(filter.diet)}::jsonb))`
          : undefined,
        filter.allergenFree?.length
          ? sql`NOT (${recipes.allergens} && ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(filter.allergenFree)}::jsonb)))`
          : undefined,
      ),
    )
    .orderBy(desc(recipes.dateModified), desc(recipes.id))
    .limit(limit);
}

/** Owner only; the recipe's versions go with it. True when a row was deleted. */
export async function deleteRecipe(db: Executor, id: string, ownerUserId: string): Promise<boolean> {
  const gone = await db
    .delete(recipes)
    .where(and(eq(recipes.id, id), eq(recipes.ownerUserId, ownerUserId)))
    .returning({ id: recipes.id });
  return gone.length > 0;
}
