import type { ReactElement, ReactNode } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The dot and words of "Unsaved changes": never colour alone. */
function UnsavedLabel(): ReactElement {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="size-2 rounded-full bg-foreground" />
      {t('form.unsaved')}
    </span>
  );
}

/** A live region that says "Unsaved changes" while `show`: for forms that keep their own Save button. */
export function UnsavedTag({ show }: { readonly show: boolean }): ReactElement {
  return (
    <p role="status" className="text-small text-muted-foreground">
      {show ? <UnsavedLabel /> : null}
    </p>
  );
}

interface Props {
  readonly dirty: boolean;
  readonly pending: boolean;
  /** The saved-just-now message; shown while nothing is unsaved. */
  readonly savedMessage: string | null;
  /** Another reason Save can't go ahead (an invalid field), as words. */
  readonly blockedReason?: string | undefined;
  readonly label: string;
  readonly pendingLabel: string;
}

/** A form's Save button and the one line that says why it is off, or that something is unsaved, or that it saved. */
export function SaveBar({ dirty, pending, savedMessage, blockedReason, label, pendingLabel }: Props): ReactElement {
  const { t } = useTranslation();
  const noteId = useId();
  const disabled = !dirty || Boolean(blockedReason) || pending;
  let note: ReactNode = savedMessage ?? t('form.noChanges');
  if (dirty) note = <UnsavedLabel />;
  if (blockedReason) note = blockedReason;
  if (pending) note = null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="submit" className="h-11 px-6" disabled={disabled} aria-describedby={note ? noteId : undefined}>
        {pending ? pendingLabel : label}
      </Button>
      <p id={noteId} role="status" className="text-small text-muted-foreground">
        {note}
      </p>
    </div>
  );
}
