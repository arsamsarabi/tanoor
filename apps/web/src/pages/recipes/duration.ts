import { durationMinutes } from '@tanoor/core/recipes';
import type { TFunction } from 'i18next';

/** "1 h 30 min" from an ISO 8601 duration; days count as hours. */
export function duration(iso: string, t: TFunction): string {
  const total = durationMinutes(iso) ?? 0;
  const [h, m] = [Math.floor(total / 60), total % 60];
  return [h ? t('recipes.time.hours', { count: h }) : '', m || !h ? t('recipes.time.minutes', { count: m }) : '']
    .filter(Boolean)
    .join(' ');
}
