// The two secrets a calendar app holds. Both are random, shown once and stored only as a SHA-256.
import { hashInviteToken } from '@/instance/invites';

/** 32 characters, none easily misread, so five random bits each. */
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** 24 characters (120 bits) in groups of four, as it is typed into a calendar app. */
export function newAppPassword(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => ALPHABET[b & 31]).join('');
  return chars.match(/.{4}/g)?.join('-') ?? chars;
}

export const newFeedToken = (): string => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');

/** Grouping and case don't matter in a typed password. */
export const hashAppPassword = (typed: string): Promise<string> =>
  hashInviteToken(typed.replace(/[\s-]/g, '').toLowerCase());

export const hashFeedToken: (token: string) => Promise<string> = hashInviteToken;
