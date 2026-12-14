// A shopping list made from the meal plan: the recipes the caller may open, merged, less what they have.
import type { z } from '@hono/zod-openapi';
import { NotFoundError, ValidationError } from '@tanoor/core/errors';
import type { IngredientItem } from '@tanoor/core/recipes';
import { type IngredientUse, type MergedIngredient, mergeIngredients, pantryMatcher } from '@tanoor/core/shopping';
import { type Db, repo } from '@tanoor/db';
import { linkedRecipes } from '@/meal-plan';
import { SHOPPING_LIMITS, type ShoppingFromPlan, type ShoppingFromPlanInput } from './schemas';

const nameOf = (item: IngredientItem): string => [item, ...item.alternatives].map((i) => i.name).join(' or ');

/** Recipe lines run longer than a list item may. */
const fitted = (line: MergedIngredient): MergedIngredient => ({
  name: line.name.slice(0, SHOPPING_LIMITS.itemName),
  quantity: line.quantity,
  unitText: line.unitText?.slice(0, SHOPPING_LIMITS.unitText) ?? null,
});

/** The meals asked for, each with the ingredient lines it adds. */
async function ingredientsOf(
  db: Db,
  userId: string,
  { from, to, householdId }: z.output<typeof ShoppingFromPlanInput>,
): Promise<{
  required: IngredientUse[];
  optional: IngredientUse[];
  withoutIngredients: { name: string; startDate: string }[];
}> {
  const households = (await repo.listHouseholdsOf(db, userId)).map((h) => h.id);
  if (householdId && !households.includes(householdId)) throw new NotFoundError('household not found');
  const rows = (await repo.listMealEntries(db, userId, households, from, to)).filter(
    (r) => householdId === undefined || r.householdId === householdId,
  );
  // The planner's own rule for which recipe a viewer may reach: nothing else is ever loaded.
  const linked = await linkedRecipes(db, userId, rows);
  const ids = [...new Set(rows.flatMap((r) => linked(r)?.id ?? []))];
  const recipes = new Map((await repo.findRecipeContents(db, ids)).map((r) => [r.id, r]));

  const required: IngredientUse[] = [];
  const optional: IngredientUse[] = [];
  const withoutIngredients: { name: string; startDate: string }[] = [];
  for (const row of rows) {
    const recipe = recipes.get(linked(row)?.id ?? '');
    const items = recipe?.recipeIngredient.flatMap((s) => s.items) ?? [];
    if (!items.length) withoutIngredients.push({ name: row.name, startDate: row.startDate });
    const factor = row.recipeYield && recipe?.recipeYield ? row.recipeYield / recipe.recipeYield.value : 1;
    for (const item of items) {
      const use = { name: nameOf(item), quantity: item.quantity, unitText: item.unitText, factor };
      (item.optional ? optional : required).push(use);
    }
  }
  return { required, optional, withoutIngredients };
}

export async function fromPlan(
  db: Db,
  userId: string,
  input: z.output<typeof ShoppingFromPlanInput>,
): Promise<z.infer<typeof ShoppingFromPlan>> {
  const { required, optional, withoutIngredients } = await ingredientsOf(db, userId, input);
  const have = pantryMatcher(await repo.listPantryThings(db, userId));
  const merged = mergeIngredients(required).map(fitted);
  const items = merged.filter((m) => !have(m.name));
  const report = {
    itemCount: items.length,
    onHand: merged.flatMap((m) => {
      const found = have(m.name);
      return found ? [{ ...m, expires: found.expires }] : [];
    }),
    optional: mergeIngredients(optional).map(fitted),
    withoutIngredients,
  };
  if (!items.length) return { listId: null, ...report };
  if (items.length > SHOPPING_LIMITS.items) {
    throw new ValidationError(
      `That is ${items.length} things, and a list holds ${SHOPPING_LIMITS.items}. Pick fewer days.`,
    );
  }
  if ((await repo.countShoppingLists(db, userId)) >= SHOPPING_LIMITS.lists) {
    throw new ValidationError(`You can have up to ${SHOPPING_LIMITS.lists} shopping lists.`);
  }
  // All of it or none: half a shopping list is worse than an error.
  const listId = await db.transaction(async (tx) => {
    const { id } = await repo.insertShoppingList(tx, userId, input.name);
    await repo.insertShoppingListItems(tx, id, items);
    return id;
  });
  return { listId, ...report };
}
