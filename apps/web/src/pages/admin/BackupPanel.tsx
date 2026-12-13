import { IconDatabaseImport, IconDownload } from '@tabler/icons-react';
import { type ChangeEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { FileUpload } from '@/components/smoothui/file-upload';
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
    <>
      <SettingsCard title={t('backup.title')} description={t('backup.intro')}>
        <div className="flex flex-col items-start gap-2">
          <Button asChild className="h-11 px-6">
            <a href={BACKUP_URL} download>
              <IconDownload aria-hidden />
              {t('backup.download')}
            </a>
          </Button>
          <p className="text-small text-muted-foreground">{t('backup.downloadHint')}</p>
        </div>
      </SettingsCard>

      <SettingsCard title={t('backup.restore.title')} description={t('backup.restore.warning')}>
        {restore.isError ? <FormError message={t('backup.restore.error', { message })} /> : null}
        <FileUpload
          accept=".gz,.tgz,application/gzip"
          label={t('backup.restore.choose')}
          inputLabel={t('backup.restore.file')}
          dropLabel={t('backup.restore.drop')}
          hint={file ? t('backup.restore.chosen', { file: file.name }) : t('backup.restore.fileHint')}
          onFile={(next: File): void => {
            restore.reset();
            setFile(next);
          }}
        />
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
      </SettingsCard>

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
    </>
  );
}
