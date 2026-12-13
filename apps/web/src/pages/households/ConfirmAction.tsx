import type { ReactElement, ReactNode } from 'react';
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/** A destructive button that asks first. `name` is its accessible name when the label alone is ambiguous. */
export function ConfirmAction({
  label,
  name,
  title,
  body,
  icon,
  onConfirm,
}: {
  readonly label: string;
  readonly name?: string;
  readonly title: string;
  readonly body: string;
  readonly icon: ReactNode;
  readonly onConfirm: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="destructive" className="h-11 px-4" aria-label={name}>
          {icon}
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 px-4">{t('households.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={onConfirm}>
            {icon}
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
