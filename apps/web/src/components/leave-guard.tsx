import { IconTrash } from '@tabler/icons-react';
import { useBlocker } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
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

const BLOCK = (): boolean => true;

/** While `dirty`, any way out (a link, the dock, a tab close) asks first, since leaving throws the changes away. */
export function LeaveGuard({ dirty, body }: { readonly dirty: boolean; readonly body: string }): ReactElement {
  const { t } = useTranslation();
  const blocker = useBlocker({ shouldBlockFn: BLOCK, disabled: !dirty, withResolver: true });
  return (
    <AlertDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open: boolean): void => void (open || blocker.reset?.())}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('form.discard.title')}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 px-4">{t('form.discard.keep')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={(): void => blocker.proceed?.()}>
            <IconTrash aria-hidden />
            {t('form.discard.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
