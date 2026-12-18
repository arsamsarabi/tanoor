// Planned meals. These queries do not decide who may see one: the server applies mealPlanActions
// (@tanoor/core) before it reads or writes.
import type { MealSlotSetting } from '@tanoor/core/meal-plans';
import { and, asc, between, count, desc, eq, inArray, or } from 'drizzle-orm';
import type { Executor } from '../client';
import { mealPlanEntries, mealPlanSettings, recipes } from '../schema';
import { grantedTo } from './grants';
import { followsOwner } from './social';

export type MealEntryRow = typeof mealPlanEntries.$inferSelect;
export type MealEntryValues = Omit<
  typeof mealPlanEntries.$inferInsert,
  'id' | 'version' | 'dateCreated' | 'dateModified'
>;
/** Which plan: a person's own, or a household's. */
export type MealPlanTarget = { ownerUserId: string } | { householdId: string };

const onPlan = (target: MealPlanTarget): ReturnType<typeof eq> =>
  'householdId' in target
    ? eq(mealPlanEntries.householdId, target.householdId)
    : eq(mealPlanEntries.ownerUserId, target.ownerUserId);

/** The user's own meals and those of the given households, in the order they are eaten. */
export function listMealEntries(
  db: Executor,
  userId: string,
  householdIds: readonly string[],
  from: string,
  to: string,
): Promise<MealEntryRow[]> {
  return db
    .select()
    .from(mealPlanEntries)
    .where(
      and(
        between(mealPlanEntries.startDate, from, to),
        or(
          eq(mealPlanEntries.ownerUserId, userId),
          householdIds.length ? inArray(mealPlanEntries.householdId, [...householdIds]) : undefined,
        ),
      ),
    )
    .orderBy(
      asc(mealPlanEntries.startDate),
      asc(mealPlanEntries.startTime),
      asc(mealPlanEntries.dateCreated),
      asc(mealPlanEntries.id),
    );
}

export async function findMealEntry(db: Executor, id: string): Promise<MealEntryRow | undefined> {
  const [row] = await db.select().from(mealPlanEntries).where(eq(mealPlanEntries.id, id));
  return row;
}

/** The dates are for a meal brought back from an export, otherwise it is made now; `id` for a calendar app's. */
export async function insertMealEntry(
  db: Executor,
  values: MealEntryValues & { dateCreated?: Date; dateModified?: Date },
  id: string = crypto.randomUUID(),
): Promise<MealEntryRow> {
  const [row] = await db
    .insert(mealPlanEntries)
    .values({ ...values, id })
    .returning();
  if (!row) throw new Error('insert returned no meal');
  return row;
}

/** Writes over version `version` only; undefined when the meal has moved on or gone. */
export async function updateMealEntry(
  db: Executor,
  id: string,
  version: number,
  values: Partial<MealEntryValues>,
): Promise<MealEntryRow | undefined> {
  const [row] = await db
    .update(mealPlanEntries)
    .set({ ...values, version: version + 1, dateModified: new Date() })
    .where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.version, version)))
    .returning();
  return row;
}

export async function deleteMealEntry(db: Executor, id: string, version: number): Promise<boolean> {
  const gone = await db
    .delete(mealPlanEntries)
    .where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.version, version)))
    .returning({ id: mealPlanEntries.id });
  return gone.length > 0;
}

export async function countMealEntries(db: Executor, target: MealPlanTarget, day?: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(mealPlanEntries)
    .where(and(onPlan(target), day ? eq(mealPlanEntries.startDate, day) : undefined));
  return row?.n ?? 0;
}

/** The plan of the newest meal this user added: a household's id, null for their own, undefined for none yet. */
export async function lastMealHousehold(db: Executor, userId: string): Promise<string | null | undefined> {
  const [row] = await db
    .select({ householdId: mealPlanEntries.householdId })
    .from(mealPlanEntries)
    .where(eq(mealPlanEntries.createdByUserId, userId))
    .orderBy(desc(mealPlanEntries.dateCreated), desc(mealPlanEntries.id))
    .limit(1);
  return row?.householdId;
}

export async function findMealSlots(db: Executor, userId: string): Promise<MealSlotSetting[] | undefined> {
  const [row] = await db.select().from(mealPlanSettings).where(eq(mealPlanSettings.userId, userId));
  return row?.slots;
}

export async function saveMealSlots(db: Executor, userId: string, slots: MealSlotSetting[]): Promise<void> {
  await db
    .insert(mealPlanSettings)
    .values({ userId, slots })
    .onConflictDoUpdate({ target: mealPlanSettings.userId, set: { slots } });
}

/** What it takes to apply core's canRead to many recipes at once. */
export async function findRecipesForPlan(
  db: Executor,
  ids: readonly string[],
  viewerId: string,
): Promise<
  (Pick<typeof recipes.$inferSelect, 'id' | 'name' | 'ownerUserId' | 'visibility' | 'hiddenAt'> & {
    granted: boolean;
    follows: boolean;
  })[]
> {
  if (!ids.length) return [];
  const columns = {
    id: recipes.id,
    name: recipes.name,
    ownerUserId: recipes.ownerUserId,
    visibility: recipes.visibility,
    hiddenAt: recipes.hiddenAt,
  };
  const found = await db
    .select(columns)
    .from(recipes)
    .where(inArray(recipes.id, [...ids]));
  const granted = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(inArray(recipes.id, [...ids]), grantedTo(viewerId)));
  const followed = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(inArray(recipes.id, [...ids]), eq(recipes.visibility, 'followers'), followsOwner(viewerId)));
  const reached = new Set(granted.map((g) => g.id));
  const following = new Set(followed.map((g) => g.id));
  return found.map((r) => ({ ...r, granted: reached.has(r.id), follows: following.has(r.id) }));
}

/** For the user's export: the meals on their own plan. */
export function listMealEntriesForExport(db: Executor, ownerUserId: string): Promise<MealEntryRow[]> {
  return db
    .select()
    .from(mealPlanEntries)
    .where(eq(mealPlanEntries.ownerUserId, ownerUserId))
    .orderBy(asc(mealPlanEntries.startDate), asc(mealPlanEntries.startTime), asc(mealPlanEntries.id));
}

/** What a shopping list needs from a recipe. Ask only for ids the viewer has been cleared to read. */
export function findRecipeContents(
  db: Executor,
  ids: readonly string[],
): Promise<Pick<typeof recipes.$inferSelect, 'id' | 'recipeIngredient' | 'recipeYield'>[]> {
  if (!ids.length) return Promise.resolve([]);
  return db
    .select({ id: recipes.id, recipeIngredient: recipes.recipeIngredient, recipeYield: recipes.recipeYield })
    .from(recipes)
    .where(inArray(recipes.id, [...ids]));
}
