// Household invites: one single-use code, handed over or emailed as a link. Only its hash is stored.
import { ConflictError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { canInviteAs, canManage, HOUSEHOLD_LIMITS, type HouseholdRole } from '@tanoor/core/households';
import { log } from '@tanoor/core/log';
import { type Db, repo } from '@tanoor/db';
import { householdInviteEmail, mailContext, type SendMail } from '@/email';
import { INVITE_DAYS } from '@/instance/invites';
import { hashHouseholdCode, newHouseholdCode } from './codes';
import { assertRoomForAnother, FULL, inHousehold, membershipOf, notAllowed } from './members';

export const NO_MAILER = 'This Tanoor has no email set up. Give them the code instead.';
export const CODE_UNUSABLE = 'That code has expired or has already been used. Ask for a new one.';
export const ALREADY_MEMBER = "You're already in this household.";
const TOO_MANY_PENDING = `Revoke an unused invite first: a household keeps up to ${HOUSEHOLD_LIMITS.pendingInvites}.`;

export interface InviteDeps {
  db: Db;
  /** TANOOR_URL, for the link. */
  appUrl: string;
  /** Without it there are no emailed links, only codes. */
  sendMail?: SendMail;
}

export async function createHouseholdInvite(
  { db, appUrl, sendMail }: InviteDeps,
  userId: string,
  householdId: string,
  input: { roleName: HouseholdRole; email?: string | undefined },
): Promise<{ invite: repo.HouseholdInviteRow; code: string; url: string; emailed: boolean }> {
  const code = newHouseholdCode();
  const codeHash = await hashHouseholdCode(code);
  const { invite, household } = await inHousehold(db, householdId, userId, async (tx, mine) => {
    if (!canInviteAs(mine.role, input.roleName)) throw notAllowed();
    if (input.email && !sendMail) throw new ValidationError(NO_MAILER);
    if (mine.memberCount >= HOUSEHOLD_LIMITS.members) throw new ValidationError(FULL);
    if ((await repo.countPendingHouseholdInvites(tx, householdId)) >= HOUSEHOLD_LIMITS.pendingInvites) {
      throw new ValidationError(TOO_MANY_PENDING);
    }
    return {
      household: mine.name,
      invite: await repo.insertHouseholdInvite(tx, {
        id: crypto.randomUUID(),
        householdId,
        createdBy: userId,
        role: input.roleName,
        email: input.email ?? null,
        codeHash,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      }),
    };
  });
  const link = new URL('/households/join', appUrl);
  link.searchParams.set('code', code);
  const url = link.toString();
  if (input.email && sendMail) {
    const inviter = (await repo.findUserName(db, userId)) ?? '';
    // Not awaited: a slow mail server mustn't hold the request, and the code is shown either way.
    const ctx = await mailContext(db, appUrl);
    sendMail(householdInviteEmail({ to: input.email, household, inviter, url, code }, ctx)).catch((err: unknown) =>
      // Not the message: nodemailer's include recipient addresses.
      log.warn('household invite email failed', {
        userId,
        householdId,
        code: (err as { code?: unknown } | null)?.code,
      }),
    );
  }
  return { invite, code, url, emailed: Boolean(input.email) };
}

export async function listHouseholdInvites(
  db: Db,
  userId: string,
  householdId: string,
): Promise<repo.HouseholdInviteRow[]> {
  if (!canManage((await membershipOf(db, householdId, userId)).role)) throw notAllowed();
  return repo.listPendingHouseholdInvites(db, householdId);
}

export async function revokeHouseholdInvite(db: Db, userId: string, householdId: string, id: string): Promise<void> {
  await inHousehold(db, householdId, userId, async (tx, mine) => {
    if (!canManage(mine.role)) throw notAllowed();
    if (!(await repo.deleteHouseholdInvite(tx, householdId, id))) throw new NotFoundError('Invite not found');
  });
}

/** Joins the household the code is for. A refusal leaves the code unused. */
export async function acceptHouseholdInvite(db: Db, userId: string, typed: string): Promise<repo.HouseholdRow> {
  const codeHash = await hashHouseholdCode(typed);
  return db.transaction(async (tx) => {
    const found = await repo.findUsableHouseholdInvite(tx, codeHash);
    if (!found || !(await repo.lockHousehold(tx, found.householdId))) throw new ValidationError(CODE_UNUSABLE);
    const claimed = await repo.claimHouseholdInvite(tx, codeHash);
    if (!claimed) throw new ValidationError(CODE_UNUSABLE);
    await assertRoomForAnother(tx, userId);
    if (!(await repo.addMember(tx, claimed.householdId, userId, claimed.role))) {
      throw new ConflictError(ALREADY_MEMBER);
    }
    await repo.recordHouseholdInviteUser(tx, codeHash, userId);
    const mine = await membershipOf(tx, claimed.householdId, userId);
    if (mine.memberCount > HOUSEHOLD_LIMITS.members) throw new ValidationError(FULL);
    return mine;
  });
}
