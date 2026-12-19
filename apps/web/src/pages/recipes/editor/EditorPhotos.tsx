import { IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { PhotoPicker } from '@/components';
import { Button } from '@/components/ui/button';
import { MAX_GALLERY, moveAt, type RecipeDraft } from '@/services';
import { ListError } from './fields';
import type { RecipeEditor } from './useRecipeEditor';

interface Props {
  readonly draft: RecipeDraft;
  readonly update: RecipeEditor['update'];
  readonly err: (field: string) => string | undefined;
}

/** The Photos tab: the cover, then the gallery in order, with Move buttons like the steps. */
export function EditorPhotos({ draft, update, err }: Props): ReactElement {
  const { t } = useTranslation();
  const name = draft.name.trim() || t('recipes.editor.untitled');
  const gallery = draft.gallery;
  // From the latest gallery: a photo's upload can finish after other edits.
  const set = (next: (latest: readonly string[]) => readonly string[]): void =>
    update((d) => ({ gallery: next(d.gallery) }));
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
        <ol className="grid gap-4 empty:hidden sm:grid-cols-2">
          {gallery.map((id: string, i: number) => (
            <li key={id} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
              <PhotoPicker
                value={id}
                onChange={(next: string | null): void =>
                  set((latest) =>
                    next ? latest.map((g: string) => (g === id ? next : g)) : latest.filter((g: string) => g !== id),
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
                  className="size-11"
                  aria-label={t('photos.gallery.moveUp', { n: i + 1 })}
                  title={t('photos.gallery.moveUp', { n: i + 1 })}
                  disabled={i === 0}
                  onClick={(): void => set((latest) => moveAt(latest, i, -1))}
                >
                  <IconArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="size-11"
                  aria-label={t('photos.gallery.moveDown', { n: i + 1 })}
                  title={t('photos.gallery.moveDown', { n: i + 1 })}
                  disabled={i === gallery.length - 1}
                  onClick={(): void => set((latest) => moveAt(latest, i, 1))}
                >
                  <IconArrowDown aria-hidden />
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
            onChange={(id: string | null): void => void (id && set((latest) => [...latest, id]))}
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
