// Each user's dietary preferences: one row per user, absent until first saved.
import type { ExploreShow } from '@tanoor/core/recipes';
import { eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { userPreferences } from '../schema';

export type PreferencesRow = Omit<typeof userPreferences.$inferSelect, 'userId' | 'exploreShow' | 'pantryReminderDays'>;

/** Empty lists until the user saves something. */
export async function findPreferences(db: Executor, userId: string): Promise<PreferencesRow> {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  return {
    suitableForDiet: row?.suitableForDiet ?? [],
    allergens: row?.allergens ?? [],
    measurement: row?.measurement ?? null,
  };
}

export async function upsertPreferences(db: Executor, userId: string, values: PreferencesRow): Promise<PreferencesRow> {
  const [row] = await db
    .insert(userPreferences)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userPreferences.userId, set: values })
    .returning({
      suitableForDiet: userPreferences.suitableForDiet,
      allergens: userPreferences.allergens,
      measurement: userPreferences.measurement,
    });
  if (!row) throw new Error('upsert returned nothing');
  return row;
}

/** Explore's saved Show choice; Everyone until the person picks another. */
export async function findExploreShow(db: Executor, userId: string): Promise<ExploreShow> {
  const [row] = await db
    .select({ v: userPreferences.exploreShow })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId));
  return row?.v ?? 'everyone';
}

/** Saves it without touching the diets and allergens beside it (a new row starts them empty). */
export async function saveExploreShow(db: Executor, userId: string, show: ExploreShow): Promise<ExploreShow> {
  await db
    .insert(userPreferences)
    .values({ userId, suitableForDiet: [], allergens: [], exploreShow: show })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { exploreShow: show } });
  return show;
}

/** Days before a pantry item expires to email and badge it; null is off. */
export async function findPantryReminderDays(db: Executor, userId: string): Promise<number | null> {
  const [row] = await db
    .select({ v: userPreferences.pantryReminderDays })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId));
  return row?.v ?? null;
}

export async function savePantryReminderDays(db: Executor, userId: string, days: number | null): Promise<void> {
  await db
    .insert(userPreferences)
    .values({ userId, suitableForDiet: [], allergens: [], pantryReminderDays: days })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { pantryReminderDays: days } });
}
