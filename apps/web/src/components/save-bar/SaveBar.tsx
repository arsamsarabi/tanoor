import type { ReactElement } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** "Unsaved changes", as text with a dot: never colour alone. Announced politely when it appears. */
export function UnsavedTag({ show }: { readonly show: boolean }): ReactElement {
  const { t } = useTranslation();
  return (
    <p role="status" className="flex items-center gap-2 text-small text-muted-foreground">
      {show ? (
        <>
          <span aria-hidden className="size-2 rounded-full bg-foreground" />
          {t('form.unsaved')}
        </>
      ) : null}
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
  const note = pending ? null : blockedReason ? blockedReason : !dirty ? (savedMessage ?? t('form.noChanges')) : null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="submit" className="h-11 px-6" disabled={disabled} aria-describedby={note ? noteId : undefined}>
        {pending ? pendingLabel : label}
      </Button>
      <p id={noteId} role="status" className="text-small text-muted-foreground">
        {note}
      </p>
      {dirty && !blockedReason ? <UnsavedTag show /> : null}
    </div>
  );
}
