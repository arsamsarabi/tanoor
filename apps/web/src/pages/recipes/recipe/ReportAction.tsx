import { IconFlag } from '@tabler/icons-react';
import { REPORT_NOTE_MAX, REPORT_REASONS } from '@tanoor/core/instance';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { type Recipe, type ReportReason, useInstance, useReportRecipe, useSession } from '@/hooks';

const isReason = (v: string): v is ReportReason => (REPORT_REASONS as readonly string[]).includes(v);

function ReportForm({ recipe, onDone }: { readonly recipe: Recipe; readonly onDone: () => void }): ReactElement {
  const { t } = useTranslation();
  const report = useReportRecipe(recipe.id);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (reason) report.mutate({ reason, note: note.trim() || null }, { onSuccess: onDone });
  };
  const tooMany = report.error instanceof ApiError && report.error.status === 429;
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6">
      {report.isError ? <FormError message={tooMany ? t('report.tooMany') : t('report.error')} /> : null}
      <RadioGroup
        aria-label={t('report.reason')}
        value={reason ?? ''}
        onValueChange={(v: string): void => {
          if (isReason(v)) setReason(v);
        }}
        className="gap-1"
      >
        <p className="font-medium">{t('report.reason')}</p>
        {REPORT_REASONS.map((r: ReportReason) => (
          <div key={r} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem id={`report-${r}`} value={r} />
            <Label htmlFor={`report-${r}`} className="min-h-11 flex-1 items-center text-base">
              {t(`report.reasons.${r}`)}
            </Label>
          </div>
        ))}
      </RadioGroup>
      <div className="flex flex-col gap-2">
        <Label htmlFor="report-note">{t('report.note')}</Label>
        <Textarea
          id="report-note"
          value={note}
          maxLength={REPORT_NOTE_MAX}
          rows={4}
          aria-describedby="report-note-count"
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setNote(e.currentTarget.value)}
        />
        <p id="report-note-count" className="text-small text-muted-foreground">
          {t('report.noteHint', { count: note.length, max: REPORT_NOTE_MAX })}
        </p>
      </div>
      <Button type="submit" className="h-11 self-start px-5" disabled={!reason || report.isPending}>
        {report.isPending ? t('report.sending') : t('report.send')}
      </Button>
    </form>
  );
}

/** Signed-in cooks see Report on other people's recipes when the instance has the button on. */
export function ReportAction({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const instance = useInstance();
  const session = useSession();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [sent, setSent] = useState(false);
  if (recipe.isOwner || !session.data || !instance.data?.reportButton) return null;
  return (
    <Sheet onOpenChange={(open: boolean): void => (open ? undefined : setSent(false))}>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" className="h-11 px-4">
          <IconFlag aria-hidden />
          {t('report.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel={t('report.close')} className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('report.title', { name: recipe.name })}</SheetTitle>
          <SheetDescription>{t('report.intro')}</SheetDescription>
        </SheetHeader>
        {sent ? (
          // Focus moves here as the form leaves, so the confirmation is read out.
          <p
            ref={(el: HTMLParagraphElement | null): void => el?.focus()}
            tabIndex={-1}
            className="px-4 pb-6 text-body outline-none"
          >
            {t('report.sent')}
          </p>
        ) : (
          <ReportForm recipe={recipe} onDone={(): void => setSent(true)} />
        )}
      </SheetContent>
    </Sheet>
  );
}
