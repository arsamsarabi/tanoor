// What a signed-in session would be refused for, asked of a secret's owner on every request.
import type { repo } from '@tanoor/db';

export function mayConnect(user: repo.CalendarAccount, requireVerified: boolean, now = new Date()): boolean {
  const banned = Boolean(user.banned) && (!user.banExpires || user.banExpires > now);
  return !banned && (!requireVerified || user.emailVerified);
}
