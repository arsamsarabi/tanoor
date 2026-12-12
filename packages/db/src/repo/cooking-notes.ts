// Cooking notes: one per user and recipe. Every query is keyed by the user, so no one reaches another's note.
import { and, eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { cookingNotes } from '../schema';

export interface CookingNoteRow {
  text: string;
  dateModified: Date | null;
}

export async function findCookingNote(db: Executor, userId: string, recipeId: string): Promise<CookingNoteRow> {
  const [row] = await db
    .select({ text: cookingNotes.text, dateModified: cookingNotes.dateModified })
    .from(cookingNotes)
    .where(and(eq(cookingNotes.userId, userId), eq(cookingNotes.recipeId, recipeId)));
  return row ?? { text: '', dateModified: null };
}

/** Saves the note; empty text removes it. */
export async function saveCookingNote(
  db: Executor,
  userId: string,
  recipeId: string,
  text: string,
): Promise<CookingNoteRow> {
  if (text === '') {
    await db.delete(cookingNotes).where(and(eq(cookingNotes.userId, userId), eq(cookingNotes.recipeId, recipeId)));
    return { text: '', dateModified: null };
  }
  const [row] = await db
    .insert(cookingNotes)
    .values({ userId, recipeId, text })
    .onConflictDoUpdate({
      target: [cookingNotes.userId, cookingNotes.recipeId],
      set: { text, dateModified: new Date() },
    })
    .returning({ text: cookingNotes.text, dateModified: cookingNotes.dateModified });
  if (!row) throw new Error('upsert returned nothing');
  return row;
}
