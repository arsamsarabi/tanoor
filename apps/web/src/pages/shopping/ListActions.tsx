import { IconPencil, IconTrash } from '@tabler/icons-react';
import { useNavigate } from '@tanstack/react-router';
import { type MouseEvent, type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NameForm } from '@/components';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type ShoppingList, useDeleteShoppingList, useRenameShoppingList } from '@/hooks';

/** The owner's actions on the list itself: rename, delete, and whatever is passed in (sharing). */
export function ListActions({
  list,
  disabled,
  children,
}: {
  readonly list: ShoppingList;
  readonly disabled: boolean;
  readonly children?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const rename = useRenameShoppingList(list.id);
  const remove = useDeleteShoppingList(list.id);
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (renaming) {
    return (
      <NameForm
        label={t('shopping.lists.nameLabel')}
        submitLabel={t('organisation.save')}
        initial={list.name}
        disabled={disabled}
        cancelLabel={t('organisation.cancel')}
        onCancel={(): void => setRenaming(false)}
        onSubmit={async (name: string): Promise<void> => {
          await rename.mutateAsync(name);
          setRenaming(false);
        }}
      />
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {children}
      <Button
        type="button"
        variant="outline"
        className="h-11 px-4"
        disabled={disabled}
        onClick={(): void => setRenaming(true)}
      >
        <IconPencil aria-hidden />
        {t('shopping.list.rename')}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline" className="h-11 px-4" disabled={disabled}>
            <IconTrash aria-hidden />
            {t('shopping.list.delete')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('shopping.list.deleteTitle', { name: list.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('shopping.list.deleteBody')}</AlertDialogDescription>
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
              disabled={remove.isPending}
              onClick={(e: MouseEvent<HTMLButtonElement>): void => {
                // Stay open until the delete worked, so a failure shows in the dialog.
                e.preventDefault();
                remove.mutate(undefined, { onSuccess: (): void => void navigate({ to: '/shopping' }) });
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
