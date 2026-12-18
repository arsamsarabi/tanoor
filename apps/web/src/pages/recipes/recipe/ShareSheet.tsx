import { IconAlertTriangle, IconCircleCheck, IconShare } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError, HouseholdShare } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { type Recipe, useInstance, useSetRecipeVisibility, type Visibility } from '@/hooks';
import { type PublishCheck, publishChecks } from '@/services';

const VISIBILITIES: readonly Visibility[] = ['private', 'followers', 'unlisted', 'public'];
const isVisibility = (v: string): v is Visibility => (VISIBILITIES as readonly string[]).includes(v);

/** Advice before going public: what is missing, and what readers will see. Never blocks. */
function PublishChecklist({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="share-checklist" className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <h3 id="share-checklist" className="font-heading text-group">
        {t('recipes.share.checklist.title')}
      </h3>
      <p className="text-small text-muted-foreground">{t('recipes.share.checklist.intro')}</p>
      <ul className="flex flex-col gap-2">
        {publishChecks(recipe).map((c: PublishCheck) => (
          <li key={c.id} className="flex items-start gap-2 text-small">
            {c.ok ? (
              <IconCircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            ) : (
              <IconAlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            )}
            <span className={c.ok ? 'text-muted-foreground' : undefined}>
              {c.id === 'credit'
                ? c.host
                  ? t('recipes.share.checklist.credit.source', { host: c.host })
                  : t('recipes.share.checklist.credit.own')
                : t(`recipes.share.checklist.${c.id}.${c.ok ? 'ok' : 'missing'}`)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Owner only. Choosing a visibility saves it at once; A hidden
 * recipe's link opens for nobody else, so none is offered. */
export function ShareSheet({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const save = useSetRecipeVisibility(recipe.id);
  const social = Boolean(useInstance().data?.social);
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [saved, setSaved] = useState(false);
  const url = `${window.location.origin}/recipes/${recipe.id}`;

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
        <Button
          type="button"
          variant="outline"
          className="size-11"
          aria-label={t('recipes.share.open')}
          title={t('recipes.share.open')}
        >
          <IconShare aria-hidden />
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
          <RadioGroup
            aria-label={t('recipes.share.who')}
            value={recipe.visibility}
            onValueChange={choose}
            className="gap-3"
          >
            {VISIBILITIES.filter((v: Visibility) => v !== 'followers' || social || recipe.visibility === v).map(
              (v: Visibility) => (
                <div key={v} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <RadioGroupItem id={`share-${v}`} value={v} aria-describedby={`share-${v}-body`} className="mt-1" />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`share-${v}`} className="min-h-6 text-base">
                      {t(`recipes.visibility.${v}`)}
                    </Label>
                    <p id={`share-${v}-body`} className="text-small text-muted-foreground">
                      {t(`recipes.share.about.${v}`)}
                    </p>
                  </div>
                </div>
              ),
            )}
          </RadioGroup>
          {recipe.hidden ? null : <PublishChecklist recipe={recipe} />}
          {recipe.visibility === 'private' || recipe.hidden ? null : (
            <CopyLinkField url={url} label={t('recipes.share.link')} />
          )}
          <p role="status" className="text-small text-muted-foreground">
            {saved ? t('recipes.share.saved') : null}
          </p>
          <HouseholdShare resourceType="recipe" resourceId={recipe.id} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
