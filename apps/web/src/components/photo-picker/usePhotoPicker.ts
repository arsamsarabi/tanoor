// The picker's flow: a chosen file waits in the crop sheet; the confirmed crop is exported, checked against
// the upload limit and uploaded; the new photo's id goes to the caller, and a local preview shows it until the
// server's sizes are ready.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type MediaAsset, useMediaAsset, useUploadPhoto } from '@/hooks/media';
import { cropToBlob } from '@/lib/photo';
import { type Area, MAX_UPLOAD_BYTES } from '@/services';

export interface PhotoPicker {
  /** The file waiting to be cropped; the crop sheet is open while it is set. */
  readonly file: File | null;
  readonly choose: (file: File) => void;
  readonly cancel: () => void;
  readonly confirm: (area: Area | null) => void;
  readonly busy: boolean;
  /** A local preview of the photo just uploaded, until the server's sizes are ready. */
  readonly preview: string | null;
  readonly asset: MediaAsset | undefined;
  /** The photo is someone else's (a household member added it): its state can't be asked, only shown. */
  readonly unknown: boolean;
  readonly error: string | undefined;
}

export function usePhotoPicker(value: string | null, onChange: (id: string | null) => void): PhotoPicker {
  const { t } = useTranslation();
  const upload = useUploadPhoto();
  const [file, setFile] = useState<File | null>(null);
  const [exporting, setExporting] = useState(false);
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState<string | undefined>();
  const asset = useMediaAsset(value);
  useEffect(() => (): void => void (preview && URL.revokeObjectURL(preview.url)), [preview]);

  const confirm = (area: Area | null): void => {
    if (!file) return;
    setExporting(true);
    cropToBlob(file, area)
      .then((blob: Blob): void => {
        setFile(null);
        if (blob.size > MAX_UPLOAD_BYTES) {
          setError(t('photos.tooBig'));
          return;
        }
        upload.mutate(blob, {
          onSuccess: (a: MediaAsset): void => {
            setPreview({ id: a.id, url: URL.createObjectURL(blob) });
            onChange(a.id);
          },
          onError: (e: Error): void => setError(e.message),
        });
      })
      .catch((): void => {
        setFile(null);
        setError(t('photos.unreadable'));
      })
      .finally((): void => setExporting(false));
  };
  return {
    file,
    choose: (f: File): void => {
      setError(undefined);
      setFile(f);
    },
    cancel: (): void => setFile(null),
    confirm,
    busy: exporting || upload.isPending,
    preview: preview && preview.id === value ? preview.url : null,
    asset: asset.data,
    unknown: asset.error?.status === 404,
    error: error ?? (asset.data?.state === 'failed' ? (asset.data.failure ?? t('photos.unreadable')) : undefined),
  };
}
