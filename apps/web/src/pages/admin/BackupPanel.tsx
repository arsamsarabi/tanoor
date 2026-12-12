import { IconDatabaseImport, IconDownload } from '@tabler/icons-react';
import { type ChangeEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useRestoreBackup } from '@/hooks';
import { canRestore, RESTORE_WORD, RestoreError } from '@/services';

const BACKUP_URL = '/api/admin/backup';

/** Admin-only (this page's route is): download the whole instance, or replace it with a backup file. */
export function BackupPanel(): ReactElement {
  const { t } = useTranslation();
  const restore = useRestoreBackup();
  const [file, setFile] = useState<File | null>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const close = (): void => {
    setOpen(false);
    setTyped('');
  };
  const message =
    restore.error instanceof RestoreError && restore.error.message
      ? restore.error.message
      : t('backup.restore.unknownError');
  return (
    <section className="mt-6 flex flex-col gap-4 border-t pt-6" aria-labelledby="backup-title">
      <h2 id="backup-title" className="font-heading text-section">
        {t('backup.title')}
      </h2>
      <p className="text-body text-muted-foreground">{t('backup.intro')}</p>
      <div className="flex flex-col items-start gap-2">
        <Button asChild className="h-11 px-6">
          <a href={BACKUP_URL} download>
            <IconDownload aria-hidden />
            {t('backup.download')}
          </a>
        </Button>
        <p className="text-small text-muted-foreground">{t('backup.downloadHint')}</p>
      </div>

      <div className="flex flex-col gap-3 border-t pt-4">
        <h3 className="font-heading text-body font-medium">{t('backup.restore.title')}</h3>
        <p className="text-body text-muted-foreground">{t('backup.restore.warning')}</p>
        {restore.isError ? <FormError message={t('backup.restore.error', { message })} /> : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="backup-file">{t('backup.restore.file')}</Label>
          <input
            id="backup-file"
            type="file"
            accept=".gz,.tgz,application/gzip"
            className="min-h-11 w-full text-body file:me-3 file:h-9 file:rounded-lg file:border file:border-input file:bg-background file:px-3 file:text-small file:font-medium"
            onChange={(e: ChangeEvent<HTMLInputElement>): void => {
              restore.reset();
              setFile(e.target.files?.[0] ?? null);
            }}
          />
        </div>
        <div>
          <Button
            type="button"
            variant="destructive"
            className="h-11 px-6"
            disabled={file === null}
            onClick={() => setOpen(true)}
          >
            <IconDatabaseImport aria-hidden />
            {t('backup.restore.open')}
          </Button>
        </div>
      </div>

      <AlertDialog
        open={open}
        onOpenChange={(next: boolean): void => (restore.isPending ? undefined : next ? setOpen(true) : close())}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('backup.restore.dialogTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('backup.restore.dialogBody', { file: file?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Button asChild variant="outline" className="h-11 px-4 self-start">
            <a href={BACKUP_URL} download>
              <IconDownload aria-hidden />
              {t('backup.restore.downloadFirst')}
            </a>
          </Button>
          <TextField
            label={t('backup.restore.confirmLabel', { word: RESTORE_WORD })}
            value={typed}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={restore.isPending}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setTyped(e.target.value)}
          />
          <p role="status" className="text-small text-muted-foreground">
            {restore.isPending ? t('backup.restore.pending') : null}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4" disabled={restore.isPending}>
              {t('backup.restore.cancel')}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="h-11 px-4"
              disabled={!canRestore(file, typed) || restore.isPending}
              onClick={() => file && restore.mutate(file, { onError: close })}
            >
              {restore.isPending ? t('backup.restore.restoring') : t('backup.restore.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
