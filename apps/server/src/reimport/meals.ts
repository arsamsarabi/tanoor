// The meals of an export go back onto the importer's own plan, never a household's. A meal is already
// there when a plan they can see holds its id or identifier, so one moved to a household isn't doubled;
// for a file without ids, when their own plan has the same day, time, slot and name. None is changed.
import { MEAL_SLOTS } from '@tanoor/core/meal-plans';
import { type Executor, repo } from '@tanoor/db';
import { z } from 'zod';
import { MEAL_PLAN_LIMITS, mealFields } from '@/meal-plan/schemas';
import { mayRead } from '@/recipes/recipes-service';
import type { ImportResult } from './schemas';

type Meals = z.infer<typeof ImportResult>['meals'];

const stamp = z.iso
  .datetime({ offset: true })
  .transform((s) => new Date(s))
  .optional()
  .catch(undefined);

/** One object of meal-plan.json, held to the rules of adding a meal. */
const Meal = z.object({
  id: z.uuid().optional(),
  identifier: z.uuid().optional(),
  startDate: mealFields.startDate,
  startTime: mealFields.startTime.unwrap(),
  mealSlot: z.enum(MEAL_SLOTS),
  name: mealFields.name.unwrap(),
  recipeId: z.uuid().nullable().catch(null),
  recipeYield: mealFields.recipeYield.default(null),
  description: mealFields.description.default(null),
  dateCreated: stamp,
  dateModified: stamp,
});
type Meal = z.infer<typeof Meal>;

const Label = z.object({
  name: z
    .string()
    .transform((s) => s.slice(0, MEAL_PLAN_LIMITS.name))
    .catch('Unnamed'),
  startDate: z.iso.date().nullable().catch(null),
});

const contentOf = (m: { startDate: string; startTime: string; mealSlot: string; name: string }): string =>
  JSON.stringify([m.startDate, m.startTime.slice(0, 5), m.mealSlot, m.name]);

/** The recipe each meal may be linked to here: the one this import added or found, else one they may read. */
async function linker(
  tx: Executor,
  userId: string,
  recipeIds: ReadonlyMap<string, string>,
): Promise<(id: string) => Promise<string | null>> {
  const own = new Map<string, string>();
  for (const r of await repo.listOwnRecipes(tx, userId)) {
    if (r.identifier) own.set(r.identifier, r.id);
    own.set(r.id, r.id);
  }
  const found = new Map<string, string | null>();
  return async (id: string): Promise<string | null> => {
    const known = found.get(id);
    if (known !== undefined) return known;
    // The same rule as planning it by hand: a recipe you can't read is never linked.
    const row = await repo.findRecipe(tx, recipeIds.get(id) ?? own.get(id) ?? id);
    const link = row && (await mayRead(tx, row, userId)) ? row.id : null;
    found.set(id, link);
    return link;
  };
}

export async function addMeals(
  tx: Executor,
  userId: string,
  raw: unknown[],
  recipeIds: ReadonlyMap<string, string>,
  result: Meals,
): Promise<void> {
  if (raw.length === 0) return;
  const households = (await repo.listHouseholdsOf(tx, userId)).map((h) => h.id);
  const there = await repo.listMealEntries(tx, userId, households, '2000-01-01', '2199-12-31');
  const byKey = new Map(there.flatMap((r) => [r.id, r.identifier ?? r.id].map((k) => [k, r] as const)));
  const own = there.filter((r) => r.ownerUserId === userId);
  const perDay = new Map<string, number>();
  for (const r of own) perDay.set(r.startDate, (perDay.get(r.startDate) ?? 0) + 1);
  let total = own.length;

  const taken = new Set<string>();
  const claimed = new Set<string>();
  const unknown: Meal[] = [];
  for (const item of raw) {
    const parsed = Meal.safeParse(item);
    if (!parsed.success) {
      result.skipped.push({ ...Label.catch({ name: 'Unnamed', startDate: null }).parse(item), reason: 'unreadable' });
      continue;
    }
    const meal = parsed.data;
    const keys = [meal.id, meal.identifier].filter((k) => k !== undefined);
    if (keys.some((k) => taken.has(k))) {
      result.skipped.push({ name: meal.name, startDate: meal.startDate, reason: 'duplicate' });
      continue;
    }
    for (const k of keys) taken.add(k);
    const same = keys.map((k) => byKey.get(k)).find(Boolean);
    if (same) {
      claimed.add(same.id);
      result.alreadyThere++;
    } else unknown.push(meal);
  }

  // By content only after every id has claimed its meal; each meal here answers for one in the file.
  const byContent = new Map<string, number>();
  for (const r of own) {
    if (!claimed.has(r.id)) byContent.set(contentOf(r), (byContent.get(contentOf(r)) ?? 0) + 1);
  }
  const link = await linker(tx, userId, recipeIds);
  for (const meal of unknown) {
    const { id, identifier, recipeId, name, startDate } = meal;
    const left = byContent.get(contentOf(meal)) ?? 0;
    if (left > 0) {
      byContent.set(contentOf(meal), left - 1);
      result.alreadyThere++;
      continue;
    }
    const day = perDay.get(startDate) ?? 0;
    const full = total >= MEAL_PLAN_LIMITS.perPlan ? 'planFull' : day >= MEAL_PLAN_LIMITS.perDay ? 'dayFull' : null;
    if (full) {
      result.skipped.push({ name, startDate, reason: full });
      continue;
    }
    const linked = recipeId ? await link(recipeId) : null;
    if (recipeId && !linked) result.namedOnly++;
    await repo.insertMealEntry(tx, {
      identifier: identifier ?? id ?? null,
      ownerUserId: userId,
      createdByUserId: userId,
      startDate,
      startTime: meal.startTime,
      mealSlot: meal.mealSlot,
      recipeId: linked,
      name,
      recipeYield: meal.recipeYield,
      description: meal.description,
      dateCreated: meal.dateCreated,
      dateModified: meal.dateModified,
    });
    perDay.set(startDate, day + 1);
    total++;
    result.added++;
  }
}
