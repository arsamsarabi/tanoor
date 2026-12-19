// The emails Better Auth asks for: confirm your address, reset your password.

import type { Mail } from './mailer';
import { type MailContext, oneLine, renderLayout } from './templates/layout';
import { strings } from './templates/strings';

export type AccountEmailKind = 'verify' | 'reset';

export { escapeHtml } from './templates/layout';

export function accountEmail(
  kind: AccountEmailKind,
  user: { name: string; email: string },
  url: string,
  ctx: MailContext,
): Mail {
  const s = strings[kind];
  const instance = oneLine(ctx.instanceName);
  const rendered = renderLayout(s.subject(instance), ctx, {
    preheader: s.preheader,
    heading: s.heading,
    paragraphs: [s.hello(oneLine(user.name)), s.body(instance)],
    button: { label: s.button, url },
    notes: [s.expiry],
  });
  return { to: user.email, ...rendered };
}
