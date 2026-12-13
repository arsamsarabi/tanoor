import { IconPhotoPlus, IconShare } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { Direction } from 'radix-ui';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { type Recipe, useSetRecipeVisibility, type Visibility } from '@/hooks';

const VISIBILITIES: readonly Visibility[] = ['private', 'unlisted', 'public'];
const isVisibility = (v: string): v is Visibility => (VISIBILITIES as readonly string[]).includes(v);

/** Owner only. Choosing a visibility saves it at once; Unlisted and Public need a cover (Decision 6). A hidden
 * recipe's link opens for nobody else, so none is offered. */
export function ShareSheet({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const save = useSetRecipeVisibility(recipe.id);
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [saved, setSaved] = useState(false);
  const url = `${window.location.origin}/recipes/${recipe.id}`;
  const noCover = recipe.image === null;

  const choose = (v: string): void => {
    if (save.isPending || !isVisibility(v) || v === recipe.visibility) return;
    setSaved(false);
    save.mutate(v, { onSuccess: (): void => setSaved(true) });
  };
  return (
    <Sheet
      onOpenChange={(): void => {
        setSaved(false);
        save.reset();
      }}
    >
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 px-4">
          <IconShare aria-hidden />
          {t('recipes.share.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel={t('recipes.share.close')} className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">
            {t('recipes.share.title', { name: recipe.name })}
          </SheetTitle>
          <SheetDescription>{t('recipes.share.intro')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          {save.isError ? <FormError message={t('recipes.share.saveError')} /> : null}
          {recipe.hidden ? <p className="text-small">{t('recipes.share.hidden')}</p> : null}
          {noCover ? (
            <div className="flex flex-col items-start gap-2">
              <p id="share-no-cover" className="text-small">
                {t('recipes.share.needsCover')}
              </p>
              <Button asChild variant="outline" className="h-11 px-4">
                <Link to="/recipes/$recipeId/edit" params={{ recipeId: recipe.id }} search={{ tab: 'photos' }}>
                  <IconPhotoPlus aria-hidden />
                  {t('recipes.share.addCover')}
                </Link>
              </Button>
            </div>
          ) : null}
          <RadioGroup
            aria-label={t('recipes.share.who')}
            value={recipe.visibility}
            onValueChange={choose}
            className="gap-3"
          >
            {VISIBILITIES.map((v: Visibility) => {
              const locked = v !== 'private' && noCover;
              return (
                <div key={v} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <RadioGroupItem
                    id={`share-${v}`}
                    value={v}
                    disabled={locked}
                    aria-describedby={locked ? `share-${v}-body share-no-cover` : `share-${v}-body`}
                    className="mt-1"
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`share-${v}`} className="min-h-6 text-base">
                      {t(`recipes.visibility.${v}`)}
                    </Label>
                    <p id={`share-${v}-body`} className="text-small text-muted-foreground">
                      {t(`recipes.share.about.${v}`)}
                    </p>
                  </div>
                </div>
              );
            })}
          </RadioGroup>
          {recipe.visibility === 'private' || recipe.hidden ? null : (
            <CopyLinkField url={url} label={t('recipes.share.link')} />
          )}
          <p role="status" className="text-small text-muted-foreground">
            {saved ? t('recipes.share.saved') : null}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
