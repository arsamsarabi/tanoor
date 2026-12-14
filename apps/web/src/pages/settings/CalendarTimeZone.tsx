import { type ChangeEvent, type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { Label } from '@/components/ui/label';
import { browserTimeZone, useSetCalendarTimeZone } from '@/hooks';

export function CalendarTimeZone({ timeZone }: { readonly timeZone: string | null }): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const save = useSetCalendarTimeZone();
  const current = (save.isPending ? save.variables : timeZone) ?? browserTimeZone();
  const zones = [...new Set(['UTC', current, ...Intl.supportedValuesOf('timeZone')])];
  return (
    <SettingsCard title={t('calendarConnect.timeZone.title')} description={t('calendarConnect.timeZone.body')}>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{t('calendarConnect.timeZone.label')}</Label>
        {/* The browser's own picker: hundreds of zones, with type-to-find on every platform. */}
        <select
          id={id}
          value={current}
          onChange={(e: ChangeEvent<HTMLSelectElement>): void => save.mutate(e.target.value)}
          className="h-11 w-full rounded-md border border-input bg-background px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {zones.map((zone: string) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
        {save.isError ? <FormError message={t('calendarConnect.timeZone.error')} /> : null}
      </div>
    </SettingsCard>
  );
}
