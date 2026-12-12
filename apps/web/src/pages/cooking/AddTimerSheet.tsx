import { IconClockPlus } from '@tabler/icons-react';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useCookingSession } from './CookingSession';

/** A timer for anything the step text doesn't name. */
export function AddTimerSheet(): ReactElement {
  const { t } = useTranslation();
  const { startTimer } = useCookingSession();
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const minutes = Math.floor(Number(form.get('minutes') || 0));
    const seconds = Math.floor(Number(form.get('seconds') || 0));
    const total = minutes * 60 + seconds;
    if (!(total > 0) || minutes < 0 || seconds < 0 || seconds > 59 || minutes > 999) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setOpen(false);
    startTimer(String(form.get('label') ?? '').trim() || t('cooking.timers.defaultName'), total);
  };
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-12 gap-2 px-4">
          <IconClockPlus aria-hidden />
          {t('cooking.timers.add')}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" closeLabel={t('cooking.close')} className="overflow-y-auto p-4">
        <SheetHeader className="p-0">
          <SheetTitle className="font-heading text-section">{t('cooking.timers.add')}</SheetTitle>
          <SheetDescription>{t('cooking.timers.addHelp')}</SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="timer-minutes">{t('cooking.timers.minutes')}</Label>
              <Input
                id="timer-minutes"
                name="minutes"
                type="number"
                inputMode="numeric"
                min={0}
                max={999}
                className="h-12"
              />
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="timer-seconds">{t('cooking.timers.seconds')}</Label>
              <Input
                id="timer-seconds"
                name="seconds"
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                className="h-12"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timer-label">{t('cooking.timers.name')}</Label>
            <Input id="timer-label" name="label" maxLength={60} className="h-12" />
          </div>
          {invalid ? <FormError message={t('cooking.timers.invalid')} /> : null}
          <Button type="submit" className="h-12 px-6">
            {t('cooking.timers.create')}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
