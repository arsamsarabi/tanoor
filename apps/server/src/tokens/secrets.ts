// The secret behind an API token: 32 random bytes, shown once, stored only as a SHA-256. The digest of a
// high-entropy value needs no slow hash; lookups go by the digest, which is compared in constant time.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { TOKEN_PREFIX } from '@tanoor/core/tokens';

/** `tnr_` and 43 base64url characters. */
export const SECRET_PATTERN = /^tnr_[A-Za-z0-9_-]{43}$/;
const DISPLAY_PREFIX_LENGTH: number = TOKEN_PREFIX.length + 4;

export const newTokenSecret = (): string => `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;

export const hashTokenSecret = (secret: string): string => createHash('sha256').update(secret).digest('hex');

/** What a person sees to tell tokens apart: `tnr_` and four characters. */
export const displayPrefix = (secret: string): string => secret.slice(0, DISPLAY_PREFIX_LENGTH);

export const sameHash = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const BEARER = /^Bearer\s+(tnr_\S*)\s*$/i;

/** The secret in an Authorization header, when it is a Tanoor token (anything else is not ours to judge). */
export const bearerSecret = (header: string | undefined): string | undefined => header?.match(BEARER)?.[1];
