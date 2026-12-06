// Invite links: a random token in the link, its SHA-256 in the database.
import { type Db, repo } from '@tanoor/db';

export const INVITE_HEADER = 'x-tanoor-invite';
export const INVITE_DAYS = 7;

export async function hashInviteToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Buffer.from(digest).toString('hex');
}

/** Makes an invite and returns its link. The token is shown once and never stored. */
export async function createInviteLink(
  db: Db,
  createdBy: string,
  appUrl: string,
): Promise<{ invite: repo.InviteRow; url: string }> {
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const invite = await repo.createInvite(db, {
    id: crypto.randomUUID(),
    tokenHash: await hashInviteToken(token),
    createdBy,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  });
  const url = new URL('/sign-up', appUrl);
  url.searchParams.set('invite', token);
  return { invite, url: url.toString() };
}

/** Newest first, capped at 200. */
// shortcut: no pagination, an instance rarely has more live invites than this; add paging if it does.
export async function listInvites(db: Db): Promise<repo.InviteRow[]> {
  return (await repo.listInvites(db)).slice(0, 200);
}

/** False when no such invite exists. */
export const revokeInvite = (db: Db, id: string): Promise<boolean> => repo.deleteInvite(db, id);
