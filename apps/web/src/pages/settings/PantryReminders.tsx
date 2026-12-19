import { type ChangeEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { usePantryReminders, useSavePantryReminders } from '@/hooks';

const MAX_DAYS = 14;
const FIRST_DAYS = 3;

/** Opt in to the daily pantry email and choose how many days ahead. Saves at once. */
export function PantryReminders(): ReactElement | null {
  const { t } = useTranslation();
  const current = usePantryReminders();
  const save = useSavePantryReminders();
  const switchId = useId();
  const daysId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  if (!current.data) return null;
  const days = current.data.days;
  const shown = typed ?? String(days ?? FIRST_DAYS);
  const commit = (text: string): void => {
    const n = Number(text);
    if (text !== '' && Number.isInteger(n) && n >= 0 && n <= MAX_DAYS) save.mutate({ days: n });
  };
  return (
    <SettingsCard title={t('preferences.pantryReminders.title')} description={t('preferences.pantryReminders.intro')}>
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={switchId} className="text-base">
          {t('preferences.pantryReminders.email')}
        </Label>
        <Switch
          id={switchId}
          checked={days !== null}
          disabled={save.isPending}
          onCheckedChange={(on: boolean): void => save.mutate({ days: on ? Number(shown) || FIRST_DAYS : null })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={daysId}>{t('preferences.pantryReminders.days')}</Label>
        <Input
          id={daysId}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_DAYS}
          className="h-11 w-24"
          value={shown}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => {
            setTyped(e.target.value);
            if (days !== null) commit(e.target.value);
          }}
        />
        <p className="text-small text-muted-foreground">
          {t('preferences.pantryReminders.daysHint', { max: MAX_DAYS })}
        </p>
      </div>
      {save.isError ? <FormError message={t('preferences.saveError')} /> : null}
    </SettingsCard>
  );
}
