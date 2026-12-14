import { IconUpload } from '@tabler/icons-react';
import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { FileUpload } from '@/components/smoothui/file-upload';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useImportExport, useOnline } from '@/hooks';
import { ImportError } from '@/services';
import { ImportResultList } from './ImportResultList';

/** Brings an export back into your own account. */
export function ImportSection(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const online = useOnline();
  const run = useImportExport();
  const [file, setFile] = useState<File | null>(null);
  const [updateChanged, setUpdateChanged] = useState(false);
  // With no answer from the server we can't say nothing changed: it may still be importing.
  const error =
    run.error instanceof ImportError && run.error.message
      ? t('preferences.import.error', { message: run.error.message })
      : t('preferences.import.noAnswer');
  return (
    <SettingsCard title={t('preferences.import.title')} description={t('preferences.import.body')}>
      {run.isError ? <FormError message={error} /> : null}
      <FileUpload
        accept=".gz,.tgz,application/gzip"
        label={t('preferences.import.choose')}
        inputLabel={t('preferences.import.file')}
        dropLabel={t('preferences.import.drop')}
        hint={file ? t('preferences.import.chosen', { file: file.name }) : t('preferences.import.fileHint')}
        disabled={run.isPending}
        onFile={(next: File): void => {
          run.reset();
          setFile(next);
        }}
      />
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          className="mt-0.5"
          checked={updateChanged}
          disabled={run.isPending}
          aria-describedby={`${id}-hint`}
          onCheckedChange={(v: boolean | 'indeterminate'): void => setUpdateChanged(v === true)}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor={id}>{t('preferences.import.update')}</Label>
          <p id={`${id}-hint`} className="text-small text-muted-foreground">
            {t('preferences.import.updateHint')}
          </p>
        </div>
      </div>
      <div className="flex flex-col items-start gap-2">
        <Button
          type="button"
          className="h-11 px-6"
          disabled={!file || !online || run.isPending}
          onClick={() => file && run.mutate({ file, updateChanged })}
        >
          <IconUpload aria-hidden />
          {run.isPending ? t('preferences.import.importing') : t('preferences.import.submit')}
        </Button>
        {online ? null : <p className="text-small text-muted-foreground">{t('preferences.import.offline')}</p>}
      </div>
      {run.data ? <ImportResultList result={run.data} /> : null}
    </SettingsCard>
  );
}
