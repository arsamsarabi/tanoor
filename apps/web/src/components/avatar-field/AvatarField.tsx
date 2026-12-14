import { IconTrash } from '@tabler/icons-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components/form-error';
import { CropSheet } from '@/components/photo-picker/CropSheet';
import { usePhotoPicker } from '@/components/photo-picker/usePhotoPicker';
import { FileUpload } from '@/components/smoothui/file-upload';
import { Button } from '@/components/ui/button';
import { PHOTO_ACCEPT } from '@/services';

/** A round picture with add, change and remove. It saves as soon as one is chosen or removed. */
export function AvatarField({
  image,
  avatar,
  saving,
  saveError,
  onChange,
}: {
  readonly image: string | null;
  /** The picture itself; `preview` is a local copy of one just uploaded. */
  readonly avatar: (preview: string | null) => ReactNode;
  readonly saving: boolean;
  readonly saveError: string | undefined;
  readonly onChange: (image: string | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const picker = usePhotoPicker(image, onChange);
  const error = picker.error ?? saveError;
  return (
    <div className="flex flex-wrap items-center gap-4">
      {avatar(picker.preview)}
      <div className="flex flex-wrap gap-2">
        <FileUpload
          compact
          accept={PHOTO_ACCEPT}
          label={image ? t('profile.photo.change') : t('profile.photo.add')}
          disabled={picker.busy || saving}
          onFile={picker.choose}
        />
        {image ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={saving}
            onClick={() => onChange(null)}
          >
            <IconTrash aria-hidden />
            {t('profile.photo.remove')}
          </Button>
        ) : null}
      </div>
      <p role="status" className="w-full text-small text-muted-foreground empty:hidden">
        {picker.busy ? t('photos.uploading') : ''}
      </p>
      {error ? <FormError message={error} /> : null}
      <CropSheet avatar file={picker.file} busy={picker.busy} onCancel={picker.cancel} onConfirm={picker.confirm} />
    </div>
  );
}
