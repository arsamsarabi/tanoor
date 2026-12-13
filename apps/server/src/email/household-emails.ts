// The invitation to a household. The household and inviter names are another user's text: escaped, and kept to
// one line so neither can pose as more of the message. English only, like the account emails.
import { escapeHtml } from './account-emails';
import type { Mail } from './mailer';

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function householdInviteEmail(invite: {
  to: string;
  household: string;
  inviter: string;
  url: string;
  code: string;
}): Mail {
  const household = oneLine(invite.household);
  const lead = `${oneLine(invite.inviter)} invited you to the household “${household}” on Tanoor.`;
  const code = `Or enter this code under Households: ${invite.code}`;
  const note = "The link and code work once and expire in 7 days. If you weren't expecting this, ignore this email.";
  return {
    to: invite.to,
    subject: `Join “${household}” on Tanoor`,
    text: `${lead}\n\nJoin: ${invite.url}\n\n${code}\n\n${note}\n`,
    html: `<!doctype html><html lang="en"><body style="font-family:system-ui,sans-serif;line-height:1.5">
<p>${escapeHtml(lead)}</p>
<p><a href="${escapeHtml(invite.url)}">Join the household</a></p>
<p>${escapeHtml(code)}</p>
<p style="color:#666">${escapeHtml(note)}</p></body></html>`,
  };
}
