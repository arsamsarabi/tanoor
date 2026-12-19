// One responsive HTML layout and its plain-text twin, built from the same description so the two never drift.
// Mail clients are hostile: tables, inline styles, no external CSS, fonts or images. The dark-mode block is an
// extra for the clients that honour it; the inline light colours are the safe default everywhere else.
import { LANG, strings } from './strings';

/** The one place a value becomes HTML. Everything interpolated into markup goes through it. */
export const escapeHtml = (s: string): string =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

/** Names are other people's text: one line, so none can pose as more of the message. */
export const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

// Ember light, from apps/web/src/styles/palettes/ember-light.css.
const C = {
  page: '#f7f1e6',
  card: '#fffbf4',
  text: '#2a1d17',
  muted: '#6b5a50',
  primary: '#a8432a',
  onPrimary: '#fff8ee',
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export interface MailContext {
  /** The instance's own name (admin setting). */
  instanceName: string;
  /** TANOOR_URL, never taken from a request. */
  appUrl: string;
}

export interface MailBody {
  preheader: string;
  heading: string;
  /** Plain paragraphs. */
  paragraphs: string[];
  button: { label: string; url: string };
  /** Smaller print under the button. */
  notes: string[];
}

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

const para = (s: string, style = ''): string =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:24px;${style}">${escapeHtml(s)}</p>`;

export function renderLayout(subject: string, ctx: MailContext, b: MailBody): Rendered {
  const name = oneLine(ctx.instanceName);
  const why = strings.common.why(name);
  const url = escapeHtml(b.button.url);
  const html = `<!doctype html>
<html lang="${LANG}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>
@media (max-width:620px){.card{padding:24px 20px!important}}
@media (prefers-color-scheme:dark){
.page{background:#1c1411!important}.card{background:#2a1d17!important}
.t{color:#f7f1e6!important}.m{color:#c9b8ab!important}
.btn{background:#e8b04b!important;color:#2a1d17!important}.a{color:#e8b04b!important}}
</style></head>
<body class="page" style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(b.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" style="background:${C.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 8px 16px;font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:0.5px;color:${C.primary}" class="a">${escapeHtml(name)}</td></tr>
<tr><td class="card" style="background:${C.card};border-radius:12px;padding:32px 36px;font-family:${FONT};color:${C.text}">
<h1 class="t" style="margin:0 0 20px;font-size:22px;line-height:28px;color:${C.text}">${escapeHtml(b.heading)}</h1>
${b.paragraphs.map((p) => para(p).replace('<p ', '<p class="t" ')).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td class="btn" align="center" bgcolor="${C.primary}" style="border-radius:8px;background:${C.primary}"><a href="${url}" class="btn" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;font-weight:600;color:${C.onPrimary};text-decoration:none;border-radius:8px">${escapeHtml(b.button.label)}</a></td></tr></table>
${b.notes.map((n) => para(n, `font-size:14px;line-height:21px;color:${C.muted};`).replace('<p ', '<p class="m" ')).join('\n')}
<p class="m" style="margin:0;font-size:13px;line-height:20px;color:${C.muted}">${escapeHtml(strings.common.linkFallback)}<br><a href="${url}" class="a" style="color:${C.primary};word-break:break-all">${url}</a></p>
</td></tr>
<tr><td class="m" style="padding:20px 8px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}">${escapeHtml(why)}<br><a href="${escapeHtml(ctx.appUrl)}" class="a" style="color:${C.primary}">${escapeHtml(strings.common.openApp(name))}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    b.heading,
    ...b.paragraphs,
    `${b.button.label}: ${b.button.url}`,
    ...b.notes,
    '--',
    why,
    ctx.appUrl,
  ].join('\n\n');
  return { subject, html, text: `${text}\n` };
}
