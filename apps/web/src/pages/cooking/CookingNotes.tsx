import { IconNotes } from '@tabler/icons-react';
import { COOKING_NOTE_MAX } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import type { ChangeEvent, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useCookingNote, useNoteEditor, useOnline, useSession } from '@/hooks';

function NoteSheet({ children }: { readonly children: ReactNode }): ReactElement {
  const { t } = useTranslation();
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-12 gap-2 px-4">
          <IconNotes aria-hidden />
          {t('cooking.notes.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" closeLabel={t('cooking.close')} className="overflow-y-auto p-4">
        <SheetHeader className="p-0">
          <SheetTitle className="font-heading text-section">{t('cooking.notes.title')}</SheetTitle>
          <SheetDescription>{t('cooking.notes.help')}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Owns the draft above the sheet, so closing the sheet mid-save loses nothing and reopening shows the latest text. */
function EditableNote({ recipeId, saved }: { readonly recipeId: string; readonly saved: string }): ReactElement {
  const { t } = useTranslation();
  const { text, status, change, flush } = useNoteEditor(recipeId, saved);
  const online = useOnline();
  return (
    <NoteSheet>
      <div className="flex flex-col gap-2">
        <Textarea
          aria-label={t('cooking.notes.label')}
          placeholder={t('cooking.notes.placeholder')}
          value={text}
          maxLength={COOKING_NOTE_MAX}
          rows={8}
          readOnly={!online}
          aria-describedby={online ? undefined : 'note-offline'}
          className="min-h-48 text-body"
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => change(e.target.value)}
          onBlur={flush}
        />
        {online ? null : (
          <p id="note-offline" className="text-small text-muted-foreground">
            {t('offline.notesNeedConnection')}
          </p>
        )}
        <div className="flex items-center gap-3">
          {/* Polite status: said when the result changes, not on every key. */}
          <p role="status" className="text-small text-muted-foreground">
            {status === 'saving' ? t('cooking.notes.saving') : null}
            {status === 'saved' ? t('cooking.notes.saved') : null}
            {status === 'error' ? t('cooking.notes.saveError') : null}
          </p>
          {status === 'error' ? (
            <Button type="button" variant="outline" className="h-11 px-4" onClick={flush}>
              {t('cooking.notes.retry')}
            </Button>
          ) : null}
        </div>
      </div>
    </NoteSheet>
  );
}

/** The cook's private note on this recipe, in a sheet; it saves as they type. */
export function CookingNotes({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  // A failed session lookup still asks for the note: offline, it comes from the device's snapshot.
  const note = useCookingNote(recipeId, Boolean(session.data) || session.isError);
  if (note.data) return <EditableNote recipeId={recipeId} saved={note.data.text} />;
  const retry = (): void => void (session.isError ? session.refetch() : note.refetch());
  return (
    <NoteSheet>
      {session.isSuccess && !session.data ? (
        <Button asChild variant="outline" className="h-12 self-start px-4">
          <Link to="/sign-in">{t('cooking.notes.signIn')}</Link>
        </Button>
      ) : session.isError || note.isError ? (
        <LoadError message={t('cooking.notes.loadError')} onRetry={retry} />
      ) : (
        <p className="text-muted-foreground">{t('cooking.notes.loading')}</p>
      )}
    </NoteSheet>
  );
}
