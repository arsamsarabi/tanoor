import { IconRefresh, IconTrash } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components/form-error';
import { Photo } from '@/components/photo';
import { FileUpload } from '@/components/smoothui/file-upload';
import { Button } from '@/components/ui/button';
import { PHOTO_ACCEPT } from '@/services';
import { CropSheet } from './CropSheet';
import { usePhotoPicker } from './usePhotoPicker';

export interface PhotoPickerProps {
  /** Media id, or null for none. */
  readonly value: string | null;
  readonly onChange: (id: string | null) => void;
  /** What the photo is for, such as "Cover photo": names the chooser and the remove button. */
  readonly label: string;
  /** The photo's alt text once chosen. */
  readonly alt: string;
  /** A button instead of a drop zone (a step's photo). */
  readonly compact?: boolean;
  /** Replaces the default remove label (a gallery numbers its photos). */
  readonly removeLabel?: string;
}

/** Choose, crop and upload one photo, then show it with Replace and Remove. */
export function PhotoPicker({
  value,
  onChange,
  label,
  alt,
  compact = false,
  removeLabel,
}: PhotoPickerProps): ReactElement {
  const { t } = useTranslation();
  const p = usePhotoPicker(value, onChange);
  const state = p.asset?.state;
  const status = p.busy
    ? t('photos.uploading')
    : value && state !== 'ready' && state !== 'failed' && !p.unknown
      ? t('photos.processing')
      : '';
  const chooser = (
    <FileUpload
      accept={PHOTO_ACCEPT}
      label={value ? t('photos.replace') : label}
      hint={t('photos.hint')}
      dropLabel={t('photos.drop')}
      compact={compact || value !== null}
      disabled={p.busy}
      onFile={p.choose}
    />
  );
  return (
    <div className="flex flex-col gap-3">
      {value ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="aspect-[4/3] w-full max-w-64 overflow-hidden rounded-xl bg-muted">
            {p.preview ? (
              <img src={p.preview} alt={alt} className="size-full object-cover" />
            ) : state === 'ready' || p.unknown ? (
              <Photo id={value} alt={alt} sizes="16rem" className="size-full object-cover" />
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {chooser}
            <Button type="button" variant="outline" className="h-11 px-4" onClick={(): void => onChange(null)}>
              <IconTrash aria-hidden />
              {removeLabel ?? t('photos.remove')}
            </Button>
          </div>
        </div>
      ) : (
        chooser
      )}
      <p role="status" className="text-small text-muted-foreground empty:hidden">
        {status}
      </p>
      {p.error ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={p.error} />
          {state === 'failed' ? (
            <Button type="button" variant="outline" className="h-11 px-4" onClick={(): void => onChange(null)}>
              <IconRefresh aria-hidden />
              {t('photos.tryAgain')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <CropSheet file={p.file} busy={p.busy} onCancel={p.cancel} onConfirm={p.confirm} />
    </div>
  );
}
