// The daily pantry digest: one mail per opted-in cook with a confirmed address, naming the dated items of every
// pantry they may view (their own and household-shared ones) that expire within their lead time and that no
// earlier digest named. The mail template lives with the API's other mail.
import { errorFields, log } from '@tanoor/core/log';
import { type Db, repo } from '@tanoor/db';
import { mailContext } from '../../../server/src/email/context';
import type { SendMail } from '../../../server/src/email/mailer';
import { pantryDigestEmail } from '../../../server/src/email/pantry-emails';

export interface ReminderDeps {
  db: Db;
  /** Unset when the operator configured no SMTP: nothing is sent, nothing is marked sent. */
  sendMail: SendMail | undefined;
  appUrl: string;
}

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** The dates are the server's UTC day: the server never knows a cook's own date. Returns the mails sent. */
export async function sendPantryReminders(deps: ReminderDeps, now: Date = new Date()): Promise<number> {
  if (!deps.sendMail) {
    log.info('pantry reminders skipped: no SMTP configured');
    return 0;
  }
  const today = isoDay(now);
  const ctx = await mailContext(deps.db, deps.appUrl);
  let sent = 0;
  for (const who of await repo.listPantryReminderRecipients(deps.db)) {
    try {
      const until = isoDay(new Date(now.getTime() + who.days * 86_400_000));
      const items = await repo.listExpiringPantryItems(deps.db, who.userId, { from: today, until, unsent: true });
      if (items.length === 0) continue;
      await deps.sendMail(
        pantryDigestEmail(
          {
            to: who.email,
            name: who.name,
            today,
            items: items.map((i) => ({
              name: i.name,
              expires: i.expires,
              location: i.location,
              owner: i.ownerUserId === who.userId ? null : i.ownerName,
            })),
          },
          ctx,
        ),
      );
      // After the send: a crash in between mails the same items once more, never skips them.
      await repo.markPantryRemindersSent(deps.db, who.userId, items);
      sent++;
    } catch (err) {
      log.error('pantry reminder failed', { userId: who.userId, ...errorFields(err) });
    }
  }
  log.info('pantry reminders done', { sent });
  return sent;
}
