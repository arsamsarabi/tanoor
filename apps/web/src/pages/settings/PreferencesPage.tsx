import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LabelFields, LoadError, Page, PalettePicker } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Preferences, usePreferences, useSavePreferences } from '@/hooks';

function PreferencesForm({ saved }: { readonly saved: Preferences }): ReactElement {
  const { t } = useTranslation();
  const save = useSavePreferences();
  const [draft, setDraft] = useState<Preferences>(saved);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    save.mutate(draft);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <p className="text-body text-muted-foreground">{t('preferences.intro')}</p>
      {save.isError ? <FormError message={t('preferences.saveError')} /> : null}
      <LabelFields
        dietsLegend={t('preferences.diets')}
        allergensLegend={t('preferences.allergens')}
        diets={draft.suitableForDiet}
        allergens={draft.allergens}
        onDiets={(suitableForDiet: Preferences['suitableForDiet']): void => {
          save.reset();
          setDraft((d: Preferences): Preferences => ({ ...d, suitableForDiet }));
        }}
        onAllergens={(allergens: Preferences['allergens']): void => {
          save.reset();
          setDraft((d: Preferences): Preferences => ({ ...d, allergens }));
        }}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className="h-11 px-6" disabled={save.isPending}>
          {save.isPending ? t('preferences.saving') : t('preferences.save')}
        </Button>
        <p role="status" className="text-small text-muted-foreground">
          {save.isSuccess ? t('preferences.saved') : null}
        </p>
      </div>
    </form>
  );
}

/** Shaped like the form: the intro, two groups of checkboxes, and Save. */
function PreferencesSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      <SkeletonBlock className="h-5 w-4/5" />
      {['diets', 'allergens'].map((group: string) => (
        <div key={group} className="flex flex-col gap-3">
          <SkeletonBlock className="h-5 w-28" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n: number) => (
              <SkeletonBlock key={n} className="h-6" />
            ))}
          </div>
        </div>
      ))}
      <SkeletonBlock className="h-11 w-24" />
    </ContentSkeleton>
  );
}

/** The signed-in cook's diets and allergens. */
export function PreferencesPage(): ReactElement {
  const { t } = useTranslation();
  const prefs = usePreferences();
  return (
    <Page title={t('preferences.title')}>
      <section aria-labelledby="colours" className="flex flex-col gap-4">
        <h2 id="colours" className="font-heading text-section">
          {t('preferences.colours.title')}
        </h2>
        <p className="text-body text-muted-foreground">{t('preferences.colours.hint')}</p>
        <PalettePicker />
      </section>
      <section aria-labelledby="diet" className="flex flex-col gap-4 border-t pt-8">
        <h2 id="diet" className="font-heading text-section">
          {t('preferences.diet')}
        </h2>
        {prefs.data ? (
          <PreferencesForm saved={prefs.data} />
        ) : prefs.isError ? (
          <LoadError message={t('preferences.loadError')} onRetry={() => void prefs.refetch()} />
        ) : (
          <PreferencesSkeleton />
        )}
      </section>
    </Page>
  );
}
