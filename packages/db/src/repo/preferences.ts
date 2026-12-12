// Each user's dietary preferences: one row per user, absent until first saved.
import { eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { userPreferences } from '../schema';

export type PreferencesRow = Omit<typeof userPreferences.$inferSelect, 'userId'>;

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
