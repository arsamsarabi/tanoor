// The emails Better Auth asks for: confirm your address, reset your password. Plain text plus a
// minimal HTML part; callers pass plain text, escaped here. English only in Phase 1.
import type { Mail } from './mailer';

export type AccountEmailKind = 'verify' | 'reset';

export const escapeHtml = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const copy: Record<AccountEmailKind, { subject: string; lead: string; button: string; note: string }> = {
  verify: {
    subject: 'Confirm your email for Tanoor',
    lead: 'Confirm your email address to finish setting up your Tanoor account.',
    button: 'Confirm email',
    note: "This link expires in 1 hour. If you didn't create an account, you can ignore this email.",
  },
  reset: {
    subject: 'Reset your Tanoor password',
    lead: 'Someone asked to reset the password for your Tanoor account.',
    button: 'Choose a new password',
    note: "This link expires in 1 hour. If you didn't ask, you can ignore this email: your password stays the same.",
  },
};

export function accountEmail(kind: AccountEmailKind, user: { name: string; email: string }, url: string): Mail {
  const c = copy[kind];
  const hello = `Hello ${user.name},`;
  return {
    to: user.email,
    subject: c.subject,
    text: `${hello}\n\n${c.lead}\n\n${c.button}: ${url}\n\n${c.note}\n`,
    html: `<!doctype html><html lang="en"><body style="font-family:system-ui,sans-serif;line-height:1.5">
<p>${escapeHtml(hello)}</p><p>${escapeHtml(c.lead)}</p>
<p><a href="${escapeHtml(url)}">${escapeHtml(c.button)}</a></p>
<p style="color:#666">${escapeHtml(c.note)}</p></body></html>`,
  };
}
