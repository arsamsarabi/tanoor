// The invitation to a household. The household and inviter names are another user's text: escaped by the layout and
// kept to one line so neither can pose as more of the message.

import type { Mail } from './mailer';
import { type MailContext, oneLine, renderLayout } from './templates/layout';
import { strings } from './templates/strings';

export function householdInviteEmail(
  invite: { to: string; household: string; inviter: string; url: string; code: string },
  ctx: MailContext,
): Mail {
  const s = strings.householdInvite;
  const household = oneLine(invite.household);
  const inviter = oneLine(invite.inviter) || 'Someone';
  const instance = oneLine(ctx.instanceName);
  const rendered = renderLayout(s.subject(household, instance), ctx, {
    preheader: s.preheader(inviter),
    heading: s.heading,
    paragraphs: [s.body(inviter, household, instance)],
    button: { label: s.button, url: invite.url },
    notes: [s.code(invite.code), s.expiry],
  });
  return { to: invite.to, ...rendered };
}
