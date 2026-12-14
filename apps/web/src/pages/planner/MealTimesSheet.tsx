import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError } from '@/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { type MealSlot, type MealSlotSetting, useMealSettings, useOnline, useSaveMealSlots } from '@/hooks';
import { toastSuccess } from '@/lib';

function TimesForm({
  initial,
  onDone,
}: {
  readonly initial: readonly MealSlotSetting[];
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  const save = useSaveMealSlots();
  const [slots, setSlots] = useState<MealSlotSetting[]>(() => initial.map((s: MealSlotSetting) => ({ ...s })));
  const set = (slot: MealSlot, change: Partial<MealSlotSetting>): void =>
    setSlots((all: MealSlotSetting[]) => all.map((s: MealSlotSetting) => (s.slot === slot ? { ...s, ...change } : s)));
  const none = !slots.some((s: MealSlotSetting) => s.shown);
  const blank = slots.some((s: MealSlotSetting) => !s.time);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (none || blank) return;
    save.mutate(slots, {
      onSuccess: (): void => {
        toastSuccess(t('planner.times.saved'));
        onDone();
      },
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6" noValidate>
      <ul className="flex flex-col divide-y">
        {slots.map((s: MealSlotSetting) => {
          const label = t(`planner.slots.${s.slot}`);
          return (
            <li key={s.slot} className="flex min-h-14 items-center gap-3 py-2">
              <Switch
                checked={s.shown}
                aria-label={t('planner.times.show', { meal: label })}
                onCheckedChange={(shown: boolean): void => set(s.slot, { shown })}
              />
              <span className="min-w-0 flex-1">{label}</span>
              <Input
                type="time"
                className="w-32"
                aria-label={t('planner.times.time', { meal: label })}
                value={s.time}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => set(s.slot, { time: e.target.value })}
              />
            </li>
          );
        })}
      </ul>
      <FormError
        message={
          none
            ? t('planner.times.keepOne')
            : blank
              ? t('planner.times.needTime')
              : save.isError
                ? t('planner.meal.saveError')
                : undefined
        }
      />
      {online ? null : <p className="text-small text-muted-foreground">{t('planner.offline')}</p>}
      <Button type="submit" className="h-11 self-start px-5" disabled={!online || save.isPending}>
        {t('planner.times.save')}
      </Button>
    </form>
  );
}

/** Which meals the planner offers, and when they are. */
export function MealTimesSheet({
  open,
  onClose,
  onCloseAutoFocus,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCloseAutoFocus: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  const settings = useMealSettings();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={open} onOpenChange={(next: boolean): void => void (next || onClose())}>
      <SheetContent
        side={side}
        closeLabel={t('planner.close')}
        className="overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('planner.times.title')}</SheetTitle>
          <SheetDescription>{t('planner.times.intro')}</SheetDescription>
        </SheetHeader>
        {settings.data ? (
          <TimesForm initial={settings.data.slots} onDone={onClose} />
        ) : settings.isError ? (
          <div className="px-4">
            <LoadError message={t('planner.loadError')} onRetry={() => void settings.refetch()} />
          </div>
        ) : (
          <p role="status" className="px-4 text-muted-foreground">
            {t('planner.loading')}
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
