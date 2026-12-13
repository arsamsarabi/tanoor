// The one secret of a household invite: typed by hand, or carried by the emailed link. 12 characters of
// Crockford's base32 (no I, L, O or U) are 60 random bits.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const INVITE_CODE_LENGTH = 12;

/** A new code from INVITE_CODE_LENGTH random bytes, grouped as XXXX-XXXX-XXXX. */
export function inviteCodeFrom(random: Uint8Array): string {
  if (random.length < INVITE_CODE_LENGTH) throw new Error('not enough random bytes');
  const chars = [...random.subarray(0, INVITE_CODE_LENGTH)].map((b) => ALPHABET[b % 32]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/** What is hashed: case, spaces and dashes don't matter, and the letters people misread are accepted. */
export const normaliseInviteCode = (typed: string): string =>
  typed
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
