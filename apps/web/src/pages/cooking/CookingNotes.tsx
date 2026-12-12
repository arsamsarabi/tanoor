import { IconNotes } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useCookingNote, useNoteEditor, useSession } from '@/hooks';

function NoteEditor({ recipeId, saved }: { readonly recipeId: string; readonly saved: string }): ReactElement {
  const { t } = useTranslation();
  const { text, status, change, flush } = useNoteEditor(recipeId, saved);
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        aria-label={t('cooking.notes.label')}
        placeholder={t('cooking.notes.placeholder')}
        value={text}
        maxLength={10_000}
        rows={8}
        className="min-h-48 text-body"
        onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => change(e.target.value)}
        onBlur={flush}
      />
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
  );
}

function NoteBody({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const note = useCookingNote(recipeId, Boolean(session.data));
  if (session.isSuccess && !session.data) {
    return (
      <Button asChild variant="outline" className="h-12 self-start px-4">
        <Link to="/sign-in">{t('cooking.notes.signIn')}</Link>
      </Button>
    );
  }
  if (note.isError) return <LoadError message={t('cooking.notes.loadError')} onRetry={() => void note.refetch()} />;
  if (!note.data) return <p className="text-muted-foreground">{t('cooking.notes.loading')}</p>;
  return <NoteEditor recipeId={recipeId} saved={note.data.text} />;
}

/** The cook's private note on this recipe, in a sheet; it saves as they type. */
export function CookingNotes({ recipeId }: { readonly recipeId: string }): ReactElement {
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
        <NoteBody recipeId={recipeId} />
      </SheetContent>
    </Sheet>
  );
}
