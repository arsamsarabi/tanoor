import { IconCheck, IconCopy, IconShare } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import { type FocusEvent, type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { type Recipe, useSetRecipeVisibility, type Visibility } from '@/hooks';

const VISIBILITIES: readonly Visibility[] = ['private', 'unlisted', 'public'];
const isVisibility = (v: string): v is Visibility => (VISIBILITIES as readonly string[]).includes(v);

/** Owner only. Choosing a visibility saves it at once; Unlisted and Public need a cover (Decision 6). */
export function ShareSheet({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const save = useSetRecipeVisibility(recipe.id);
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  // One message at a time in the one live region.
  const [status, setStatus] = useState<'saved' | 'copied' | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const url = `${window.location.origin}/recipes/${recipe.id}`;
  const noCover = recipe.image === null;

  const copied = status === 'copied';
  // Button Copy's pattern: the label reads Copied for a moment, then goes back.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout((): void => setStatus(null), 2000);
    return (): void => clearTimeout(timer);
  }, [copied]);

  const choose = (v: string): void => {
    if (save.isPending || !isVisibility(v) || v === recipe.visibility) return;
    setStatus(null);
    setCopyFailed(false);
    save.mutate(v, { onSuccess: (): void => setStatus('saved') });
  };
  const copy = async (): Promise<void> => {
    setStatus(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopyFailed(false);
      setStatus('copied');
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <Sheet
      onOpenChange={(): void => {
        setStatus(null);
        setCopyFailed(false);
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
          {noCover ? (
            <p id="share-no-cover" className="text-sm">
              {t('recipes.share.needsCover')}
            </p>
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
                    <p id={`share-${v}-body`} className="text-sm text-muted-foreground">
                      {t(`recipes.share.about.${v}`)}
                    </p>
                  </div>
                </div>
              );
            })}
          </RadioGroup>
          {recipe.visibility === 'private' ? null : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="share-link">{t('recipes.share.link')}</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="share-link"
                  readOnly
                  value={url}
                  onFocus={(e: FocusEvent<HTMLInputElement>): void => e.currentTarget.select()}
                  className="min-w-0 flex-1"
                />
                {/* Fixed width, so the swap to Copied doesn't shift the field. The name stays put; the live region below announces it. */}
                <Button
                  type="button"
                  variant="outline"
                  aria-label={t('recipes.share.copy')}
                  className="h-11 min-w-32 px-4"
                  onClick={() => void copy()}
                >
                  {copied ? <IconCheck aria-hidden /> : <IconCopy aria-hidden />}
                  {copied ? t('recipes.share.copiedLabel') : t('recipes.share.copy')}
                </Button>
              </div>
              {copyFailed ? <FormError message={t('recipes.share.copyError')} /> : null}
            </div>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {status ? t(`recipes.share.${status}`) : null}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
