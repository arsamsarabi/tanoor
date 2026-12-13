import { IconPencil, IconTrash } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type MouseEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/empty-state';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { KindHooks, Label, LabelKind } from '@/hooks';
import { NameForm } from './NameForm';

/**
 * A cook's categories, tags or collections: create, rename in place, delete after a confirmation that says what
 * stays. `linkToCollections` turns each name into a link to that collection's page.
 */
export function LabelManager({
  kind,
  hooks,
  labels,
  linkToCollections = false,
}: {
  readonly kind: LabelKind;
  readonly hooks: Pick<KindHooks, 'useCreate' | 'useRename' | 'useDelete'>;
  readonly labels: readonly Label[];
  readonly linkToCollections?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const create = hooks.useCreate();
  const rename = hooks.useRename();
  const remove = hooks.useDelete();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Label | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <NameForm
        kind={kind}
        label={t(`organisation.${kind}.nameLabel`)}
        submitLabel={t(`organisation.${kind}.add`)}
        onSubmit={(name: string) => create.mutateAsync(name)}
      />
      {labels.length ? (
        <ul className="flex flex-col divide-y rounded-xl border">
          {labels.map((l: Label) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 p-3">
              {editing === l.id ? (
                <NameForm
                  kind={kind}
                  label={t(`organisation.${kind}.nameLabel`)}
                  submitLabel={t('organisation.save')}
                  initial={l.name}
                  cancelLabel={t('organisation.cancel')}
                  onCancel={(): void => setEditing(null)}
                  onSubmit={async (name: string): Promise<void> => {
                    await rename.mutateAsync({ id: l.id, name });
                    setEditing(null);
                  }}
                />
              ) : (
                <>
                  <div className="flex min-w-0 flex-1 flex-col">
                    {linkToCollections ? (
                      <Link
                        to="/collections/$collectionId"
                        params={{ collectionId: l.id }}
                        className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                      >
                        {l.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{l.name}</span>
                    )}
                    <span className="text-small text-muted-foreground">
                      {t(`organisation.recipeCount${l.recipeCount === 1 ? 'One' : 'Other'}`, { count: l.recipeCount })}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4"
                    aria-label={t('organisation.renameNamed', { name: l.name })}
                    onClick={(): void => setEditing(l.id)}
                  >
                    <IconPencil aria-hidden />
                    {t('organisation.rename')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4"
                    aria-label={t('organisation.deleteNamed', { name: l.name })}
                    onClick={(): void => setDeleting(l)}
                  >
                    <IconTrash aria-hidden />
                    {t('organisation.delete')}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        // Categories and tags sit under their page's hint; collections have only this to say what they are.
        // The add field is just above, so no second button.
        <EmptyState
          {...(kind === 'collections'
            ? { title: t('organisation.collections.emptyTitle'), message: t('organisation.collections.emptyHelp') }
            : { message: t(`organisation.${kind}.empty`) })}
        />
      )}
      <AlertDialog open={deleting !== null} onOpenChange={(open: boolean): void => void (open || setDeleting(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(`organisation.${kind}.deleteTitle`, { name: deleting?.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t(`organisation.${kind}.deleteBody`)}</AlertDialogDescription>
          </AlertDialogHeader>
          {remove.isError ? (
            <p role="alert" className="text-small text-destructive">
              {t('organisation.saveError')}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('organisation.keep')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 px-4"
              onClick={(e: MouseEvent<HTMLButtonElement>): void => {
                // Stay open until the delete worked, so a failure shows in the dialog.
                e.preventDefault();
                if (deleting) remove.mutate(deleting.id, { onSuccess: (): void => setDeleting(null) });
              }}
            >
              <IconTrash aria-hidden />
              {t('organisation.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
