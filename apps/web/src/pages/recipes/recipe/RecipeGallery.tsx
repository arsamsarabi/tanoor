import { Direction } from 'radix-ui';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo } from '@/components';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

/** The recipe's extra photos in order; each opens larger in a sheet. */
export function RecipeGallery({
  name,
  gallery,
}: {
  readonly name: string;
  readonly gallery: readonly string[];
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [open, setOpen] = useState<number | null>(null);
  const shown = open === null ? undefined : gallery[open];
  return (
    <section aria-labelledby="gallery" className="flex flex-col gap-4">
      <h2 id="gallery" className="font-heading text-section">
        {t('photos.gallery.label')}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {gallery.map((id: string, i: number) => (
          <li key={id}>
            <button
              type="button"
              aria-label={t('photos.view', { n: i + 1 })}
              onClick={(): void => setOpen(i)}
              className="block aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <Photo
                id={id}
                alt={t('photos.alt.gallery', { name, n: i + 1 })}
                sizes="(min-width: 640px) 33vw, 50vw"
                className="size-full object-cover transition-transform duration-300 hover:scale-105"
              />
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={shown !== undefined} onOpenChange={(o: boolean): void => void (o || setOpen(null))}>
        <SheetContent side={side} closeLabel={t('photos.close')} className="w-full sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle className="font-heading text-section">
              {t('photos.alt.gallery', { name, n: (open ?? 0) + 1 })}
            </SheetTitle>
          </SheetHeader>
          {shown ? (
            <div className="px-4 pb-4">
              <Photo
                id={shown}
                alt={t('photos.alt.gallery', { name, n: (open ?? 0) + 1 })}
                sizes="(min-width: 768px) 48rem, 100vw"
                eager
                className="w-full rounded-xl"
              />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </section>
  );
}
