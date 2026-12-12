import type { TFunction } from 'i18next';

/** A running clock: "9:58" or "1:09:58"; the whole second still left counts as shown (so 0:00 means done). */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const two = (n: number): string => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** A length in words, such as "1 h 30 min" or "90 sec". */
export function formatSpan(seconds: number, t: TFunction): string {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return [
    h && t('cooking.span.hours', { n: h }),
    m && t('cooking.span.minutes', { n: m }),
    s && t('cooking.span.seconds', { n: s }),
  ]
    .filter(Boolean)
    .join(' ');
}
