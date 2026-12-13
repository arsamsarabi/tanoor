import { IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { PhotoPicker } from '@/components';
import { Button } from '@/components/ui/button';
import { MAX_GALLERY, moveAt, type RecipeDraft } from '@/services';
import { ListError } from './fields';

interface Props {
  readonly draft: RecipeDraft;
  readonly update: (patch: Partial<RecipeDraft>) => void;
  readonly err: (field: string) => string | undefined;
}

/** The Photos tab: the cover, then the gallery in order, with Move buttons like the steps. */
export function EditorPhotos({ draft, update, err }: Props): ReactElement {
  const { t } = useTranslation();
  const name = draft.name.trim() || t('recipes.editor.untitled');
  const gallery = draft.gallery;
  const set = (next: readonly string[]): void => update({ gallery: next });
  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-section">{t('photos.cover.label')}</h2>
        <p className="text-small text-muted-foreground">{t('photos.cover.hint')}</p>
        <ListError message={err('image')} />
        <PhotoPicker
          value={draft.image}
          onChange={(image: string | null): void => update({ image })}
          label={t('photos.cover.label')}
          alt={t('photos.alt.cover', { name })}
        />
      </section>
      <section className="flex flex-col gap-3 border-t pt-6">
        <h2 className="font-heading text-section">{t('photos.gallery.label')}</h2>
        <p className="text-small text-muted-foreground">{t('photos.gallery.hint', { max: MAX_GALLERY })}</p>
        <ListError message={err('gallery')} />
        <ol className="flex flex-col gap-6">
          {gallery.map((id: string, i: number) => (
            <li key={id} className="flex flex-col gap-2">
              <PhotoPicker
                value={id}
                onChange={(next: string | null): void =>
                  set(
                    next ? gallery.map((g: string) => (g === id ? next : g)) : gallery.filter((g: string) => g !== id),
                  )
                }
                label={t('photos.gallery.add')}
                alt={t('photos.alt.gallery', { name, n: i + 1 })}
                removeLabel={t('photos.gallery.remove', { n: i + 1 })}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-3"
                  disabled={i === 0}
                  onClick={(): void => set(moveAt(gallery, i, -1))}
                >
                  <IconArrowUp aria-hidden />
                  {t('photos.gallery.moveUp', { n: i + 1 })}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-3"
                  disabled={i === gallery.length - 1}
                  onClick={(): void => set(moveAt(gallery, i, 1))}
                >
                  <IconArrowDown aria-hidden />
                  {t('photos.gallery.moveDown', { n: i + 1 })}
                </Button>
              </div>
            </li>
          ))}
        </ol>
        {gallery.length < MAX_GALLERY ? (
          // Keyed by length so the picker starts empty again after each photo is added.
          <PhotoPicker
            key={gallery.length}
            value={null}
            onChange={(id: string | null): void => void (id && set([...gallery, id]))}
            label={t('photos.gallery.add')}
            alt={name}
          />
        ) : (
          <p className="text-small text-muted-foreground">{t('photos.gallery.full')}</p>
        )}
      </section>
    </>
  );
}
