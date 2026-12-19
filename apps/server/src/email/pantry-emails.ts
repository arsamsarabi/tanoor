// The daily pantry digest. Item, place and owner names are other people's text: escaped by the layout and kept to
// one line.

import type { Mail } from './mailer';
import { type MailContext, oneLine, renderLayout } from './templates/layout';
import { strings } from './templates/strings';

/** The most items one mail lists; the rest are counted. */
export const DIGEST_MAX_ITEMS = 40;

export interface DigestItem {
  name: string;
  /** An ISO date, today or later. */
  expires: string;
  location: string | null;
  /** The pantry's owner when it is not the reader's own. */
  owner: string | null;
}

const DAY = 86_400_000;

export function pantryDigestEmail(
  digest: { to: string; name: string; today: string; items: DigestItem[] },
  ctx: MailContext,
): Mail {
  const s = strings.pantryDigest;
  const instance = oneLine(ctx.instanceName);
  const when = (iso: string): string => {
    const days = Math.round((Date.parse(iso) - Date.parse(digest.today)) / DAY);
    return `${days <= 0 ? s.today : days === 1 ? s.tomorrow : s.inDays(days)} (${iso})`;
  };
  const shown = digest.items.slice(0, DIGEST_MAX_ITEMS);
  const lines = shown.map((i) =>
    s.line(oneLine(i.name), when(i.expires), i.location && oneLine(i.location), i.owner && oneLine(i.owner)),
  );
  const rest = digest.items.length - shown.length;
  const rendered = renderLayout(s.subject(digest.items.length, instance), ctx, {
    preheader: s.preheader,
    heading: s.heading,
    paragraphs: [s.hello(oneLine(digest.name)), s.body, ...lines, ...(rest > 0 ? [s.more(rest)] : [])],
    button: { label: s.button, url: new URL('/shopping/pantry', ctx.appUrl).toString() },
    notes: [s.why],
  });
  return { to: digest.to, ...rendered };
}
