// A household invite's one secret. Apart from the service so the sign-up hook can use it too.
import { INVITE_CODE_LENGTH, inviteCodeFrom, normaliseInviteCode } from '@tanoor/core/households';
import { hashInviteToken } from '@/instance/invites';

/** The header a sign-up carries the code in; its web twin is in `useSignUp`. */
export const HOUSEHOLD_INVITE_HEADER = 'x-tanoor-household-invite';

export const newHouseholdCode = (): string =>
  inviteCodeFrom(crypto.getRandomValues(new Uint8Array(INVITE_CODE_LENGTH)));

export const hashHouseholdCode = (typed: string): Promise<string> => hashInviteToken(normaliseInviteCode(typed));
