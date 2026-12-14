import { IconCheck, IconX } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type ReactElement, useEffect, useId, useState } from 'react';
import Cropper, { type Area as CropArea, type MediaSize } from 'react-easy-crop';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { type Area, CROP_PRESETS, type CropPreset } from '@/services';

export interface CropSheetProps {
  readonly file: File | null;
  readonly busy: boolean;
  /** A profile photo: always square, shown with a round guide, and no shape to choose. */
  readonly avatar?: boolean;
  readonly onCancel: () => void;
  /** The crop in the photo's pixels; null until the cropper has measured the photo (the whole photo is used). */
  readonly onConfirm: (area: Area | null) => void;
}

/** Crops a chosen photo: a preset shape (4:3 by default, like the cards) or the photo's own, moved and zoomed. */
export function CropSheet({ file, busy, avatar = false, onCancel, onConfirm }: CropSheetProps): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [url, setUrl] = useState<string | null>(null);
  const [preset, setPreset] = useState<CropPreset>(avatar ? 'square' : 'landscape');
  const [own, setOwn] = useState(4 / 3);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    setPreset(avatar ? 'square' : 'landscape');
    setZoom(1);
    setCrop({ x: 0, y: 0 });
    return (): void => URL.revokeObjectURL(next);
  }, [file, avatar]);
  const aspect = CROP_PRESETS.find((p) => p.id === preset)?.aspect ?? own;

  return (
    <Sheet open={file !== null} onOpenChange={(open: boolean): void => void (open || onCancel())}>
      <SheetContent side={side} closeLabel={t('photos.crop.cancel')} className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('photos.crop.title')}</SheetTitle>
          <SheetDescription>{t('photos.crop.description')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4">
          <div className="relative h-72 overflow-hidden rounded-xl bg-muted sm:h-96" data-aspect={aspect.toFixed(4)}>
            {url ? (
              <Cropper
                image={url}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                cropShape={avatar ? 'round' : 'rect'}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_: CropArea, pixels: CropArea): void => setArea(pixels)}
                onMediaLoaded={(m: MediaSize): void => setOwn(m.naturalWidth / m.naturalHeight)}
              />
            ) : null}
          </div>
          {avatar ? null : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-label">{t('photos.crop.shape')}</legend>
              <RadioGroup
                value={preset}
                onValueChange={(v: string): void => setPreset(v as CropPreset)}
                className="flex flex-wrap gap-x-5 gap-y-2"
              >
                {CROP_PRESETS.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <RadioGroupItem id={`${id}-${p.id}`} value={p.id} />
                    <Label htmlFor={`${id}-${p.id}`} className="h-11">
                      {t(`photos.crop.presets.${p.id}`)}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-zoom`}>{t('photos.crop.zoom')}</Label>
            <input
              id={`${id}-zoom`}
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setZoom(Number(e.currentTarget.value))}
              className="h-11 accent-ring"
            />
          </div>
        </div>
        <SheetFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" className="h-11 px-4" onClick={onCancel}>
            <IconX aria-hidden />
            {t('photos.crop.cancel')}
          </Button>
          <Button type="button" className="h-11 px-6" disabled={busy} onClick={(): void => onConfirm(area)}>
            <IconCheck aria-hidden />
            {t('photos.crop.use')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
