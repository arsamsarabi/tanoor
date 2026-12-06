// Single-use invite links for invite-only registration. Only the token's SHA-256 is stored.
import { and, desc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { invites, users } from '../schema';

export type InviteRow = Omit<typeof invites.$inferSelect, 'tokenHash'>;

/** A listed invite, with the name of the account that used it (null while unused, or once that account is deleted). */
export type InviteListRow = InviteRow & { usedByName: string | null };

export async function createInvite(
  db: Executor,
  values: { id: string; tokenHash: string; createdBy: string; expiresAt: Date },
): Promise<InviteRow> {
  const [row] = await db.insert(invites).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  const { tokenHash: _t, ...rest } = row;
  return rest;
}

export async function listInvites(db: Executor): Promise<InviteListRow[]> {
  const { tokenHash: _t, ...columns } = invites;
  return db
    .select({
      id: columns.id,
      createdBy: columns.createdBy,
      expiresAt: columns.expiresAt,
      usedAt: columns.usedAt,
      usedBy: columns.usedBy,
      createdAt: columns.createdAt,
      usedByName: users.name,
    })
    .from(invites)
    .leftJoin(users, eq(invites.usedBy, users.id))
    .orderBy(desc(invites.createdAt))
    .limit(200);
}

export async function deleteInvite(db: Executor, id: string): Promise<boolean> {
  return (await db.delete(invites).where(eq(invites.id, id)).returning({ id: invites.id })).length > 0;
}

/** Marks a valid, unused invite as used, in one statement so two sign-ups can't share it. */
export async function claimInvite(db: Executor, tokenHash: string): Promise<boolean> {
  const claimed = await db
    .update(invites)
    .set({ usedAt: sql`now()` })
    .where(and(eq(invites.tokenHash, tokenHash), isNull(invites.usedAt), gt(invites.expiresAt, sql`now()`)))
    .returning({ id: invites.id });
  return claimed.length > 0;
}

/** Records who used a claimed invite, once their account exists. */
export async function recordInviteUser(db: Executor, tokenHash: string, userId: string): Promise<void> {
  await db
    .update(invites)
    .set({ usedBy: userId })
    .where(and(eq(invites.tokenHash, tokenHash), isNull(invites.usedBy), isNotNull(invites.usedAt)));
}
