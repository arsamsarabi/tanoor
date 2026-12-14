// Meal plan rules on top of the repository. Every read and write of a meal goes through mealPlanActions.
import type { z } from '@hono/zod-openapi';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import {
  DEFAULT_MEAL_SLOTS,
  type MealPlanAction,
  type MealSlotSetting,
  mealPlanActions,
} from '@tanoor/core/meal-plans';
import { canLinkOriginal, canRead } from '@tanoor/core/recipes';
import { type Db, type Executor, repo } from '@tanoor/db';
import { getRecipe } from '@/recipes/recipes-service';
import {
  MEAL_PLAN_LIMITS,
  type MealEntry,
  type MealEntryInput,
  type MealEntryPatch,
  type MealSettings,
} from './schemas';

type Entry = z.infer<typeof MealEntry>;
type Households = Map<string, repo.HouseholdRow>;

const notFound = (): NotFoundError => new NotFoundError('meal not found');
const stale = (): ConflictError => new ConflictError('This meal was changed somewhere else. Reload and try again.');

const householdsOf = async (db: Db, userId: string): Promise<Households> =>
  new Map((await repo.listHouseholdsOf(db, userId)).map((h) => [h.id, h]));

const actionsOn = (
  entry: { ownerUserId: string | null; householdId: string | null },
  userId: string,
  households: Households,
): readonly MealPlanAction[] => mealPlanActions(entry, userId, households.get(entry.householdId ?? '')?.role);

/**
 * The recipe each meal may link to, for this viewer. On your own plan, a recipe you chose yourself: whatever
 * you can read. Otherwise the rule for naming someone else's recipe, so an Unlisted link is never passed on.
 */
export async function linkedRecipes(
  db: Db,
  userId: string,
  rows: readonly repo.MealEntryRow[],
): Promise<(row: repo.MealEntryRow) => { id: string; name: string } | null> {
  const ids = [...new Set(rows.flatMap((r) => r.recipeId ?? []))];
  const found = new Map((await repo.findRecipesForPlan(db, ids, userId)).map((r) => [r.id, r]));
  return (row: repo.MealEntryRow): { id: string; name: string } | null => {
    const recipe = found.get(row.recipeId ?? '');
    if (!recipe) return null;
    const chosenByViewer = row.ownerUserId === userId && row.createdByUserId === userId;
    const may = chosenByViewer ? canRead : canLinkOriginal;
    return may(recipe, userId, recipe.granted) ? { id: recipe.id, name: recipe.name } : null;
  };
}

/** Rows as the viewer may see them. */
async function views(db: Db, userId: string, households: Households, rows: repo.MealEntryRow[]): Promise<Entry[]> {
  const linked = await linkedRecipes(db, userId, rows);
  return rows.map((r) => {
    const household = households.get(r.householdId ?? '');
    return {
      id: r.id,
      household: household ? { id: household.id, name: household.name } : null,
      canEdit: actionsOn(r, userId, households).includes('edit'),
      startDate: r.startDate,
      startTime: r.startTime.slice(0, 5),
      mealSlot: r.mealSlot,
      name: r.name,
      workFeatured: linked(r),
      recipeYield: r.recipeYield,
      description: r.description,
      version: r.version,
      dateCreated: r.dateCreated.toISOString(),
      dateModified: r.dateModified.toISOString(),
    };
  });
}

const view = async (db: Db, userId: string, households: Households, row: repo.MealEntryRow): Promise<Entry> =>
  (await views(db, userId, households, [row]))[0] as Entry;

export async function listEntries(db: Db, userId: string, from: string, to: string): Promise<Entry[]> {
  const households = await householdsOf(db, userId);
  return views(db, userId, households, await repo.listMealEntries(db, userId, [...households.keys()], from, to));
}

/** The plan a meal is to go on, checked: the user's own, or a household's they may plan for. */
export function planFor(userId: string, households: Households, householdId: string | null): repo.MealPlanTarget {
  if (householdId === null) return { ownerUserId: userId };
  if (!households.has(householdId)) throw new NotFoundError('household not found');
  if (!actionsOn({ ownerUserId: null, householdId }, userId, households).includes('edit')) {
    throw new ForbiddenError("You can't change this household's plan.");
  }
  return { householdId };
}

// shortcut: counted then written without a lock, so parallel requests can pass the limit by a few; lock the
// plan if the limits ever become more than a guard against abuse.
export async function checkRoom(db: Executor, target: repo.MealPlanTarget, day: string): Promise<void> {
  if ((await repo.countMealEntries(db, target, day)) >= MEAL_PLAN_LIMITS.perDay) {
    throw new ValidationError(`A day can hold up to ${MEAL_PLAN_LIMITS.perDay} meals.`);
  }
  if ((await repo.countMealEntries(db, target)) >= MEAL_PLAN_LIMITS.perPlan) {
    throw new ValidationError('This plan is full. Remove some old meals first.');
  }
}

export async function getSettings(db: Db, userId: string): Promise<z.infer<typeof MealSettings>> {
  const [slots, last, households] = await Promise.all([
    repo.findMealSlots(db, userId),
    repo.lastMealHousehold(db, userId),
    householdsOf(db, userId),
  ]);
  const writable =
    last != null && actionsOn({ ownerUserId: null, householdId: last }, userId, households).includes('edit');
  return {
    slots: slots ?? DEFAULT_MEAL_SLOTS.map((s) => ({ ...s })),
    defaultHouseholdId: writable ? last : null,
  };
}

export async function saveSettings(
  db: Db,
  userId: string,
  slots: MealSlotSetting[],
): Promise<z.infer<typeof MealSettings>> {
  await repo.saveMealSlots(db, userId, slots);
  return getSettings(db, userId);
}

const timeOf = async (db: Db, userId: string, slot: string): Promise<string> =>
  (await getSettings(db, userId)).slots.find((s) => s.slot === slot)?.time ?? '12:00';

export async function addEntry(db: Db, userId: string, input: z.output<typeof MealEntryInput>): Promise<Entry> {
  const households = await householdsOf(db, userId);
  const target = planFor(userId, households, input.householdId);
  // You plan only what you can read; the recipe's name is then visible to whoever sees the plan.
  const recipe = input.recipeId ? await getRecipe(db, input.recipeId, userId) : null;
  await checkRoom(db, target, input.startDate);
  const row = await repo.insertMealEntry(db, {
    ...target,
    createdByUserId: userId,
    startDate: input.startDate,
    startTime: input.startTime ?? (await timeOf(db, userId, input.mealSlot)),
    mealSlot: input.mealSlot,
    recipeId: recipe?.id ?? null,
    name: input.name ?? recipe?.name ?? '',
    recipeYield: input.recipeYield,
    description: input.description,
  });
  return view(db, userId, households, row);
}

/** The meal, if the user may change it. One they cannot even view does not exist. */
async function editable(db: Db, userId: string, households: Households, id: string): Promise<repo.MealEntryRow> {
  const row = await repo.findMealEntry(db, id);
  const actions = row ? actionsOn(row, userId, households) : [];
  if (!row || !actions.includes('view')) throw notFound();
  if (!actions.includes('edit')) throw new ForbiddenError("You can't change this household's plan.");
  return row;
}

export async function changeEntry(
  db: Db,
  userId: string,
  id: string,
  { version, householdId, ...patch }: z.output<typeof MealEntryPatch>,
): Promise<Entry> {
  const households = await householdsOf(db, userId);
  const row = await editable(db, userId, households, id);
  const moved = householdId !== undefined && householdId !== row.householdId;
  const target = moved ? planFor(userId, households, householdId) : null;
  // Re-sending the same recipe needs no read access: a household member edits meals whose recipe isn't theirs.
  const recipe = patch.recipeId && patch.recipeId !== row.recipeId ? await getRecipe(db, patch.recipeId, userId) : null;
  const startDate = patch.startDate ?? row.startDate;
  if (target || startDate !== row.startDate) {
    const plan = target ?? planFor(userId, households, row.householdId);
    await checkRoom(db, plan, startDate);
  }
  const updated = await repo.updateMealEntry(db, id, version, {
    ...patch,
    ...(recipe && patch.name === undefined ? { name: recipe.name } : {}),
    // Whoever links the recipe is the one who chose it (see linkedRecipes).
    ...(recipe ? { createdByUserId: userId } : {}),
    ...(target ? { ownerUserId: null, householdId: null, ...target } : {}),
  });
  if (!updated) throw stale();
  return view(db, userId, households, updated);
}

export async function removeEntry(db: Db, userId: string, id: string, version: number): Promise<void> {
  await editable(db, userId, await householdsOf(db, userId), id);
  if (!(await repo.deleteMealEntry(db, id, version))) throw stale();
}
