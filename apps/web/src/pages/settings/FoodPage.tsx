import { ALLERGENS, type Allergen, RESTRICTED_DIETS, type RestrictedDiet } from '@tanoor/core/recipes';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError, Page, SectionTabs } from '@/components';
import { MeasurementField } from '@/components/measurement-field';
import { MultiSelect } from '@/components/multi-select';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Preferences, useInstance, usePreferences, useSavePreferences } from '@/hooks';
import { PantryReminders } from './PantryReminders';

/** Every change saves itself; a line says so, and a failed save offers to try again. */
export function FoodForm({ saved }: { readonly saved: Preferences }): ReactElement {
  const { t } = useTranslation();
  const save = useSavePreferences();
  const instance = useInstance();
  const [draft, setDraft] = useState<Preferences>(saved);
  const change = (patch: Partial<Preferences>): void => {
    const next = { ...draft, ...patch };
    setDraft(next);
    save.mutate(next);
  };
  return (
    <>
      <SettingsCard title={t('preferences.diet')} description={t('preferences.dietIntro')}>
        <MultiSelect
          legend={t('preferences.diets')}
          placeholder={t('preferences.chooseDiets')}
          options={RESTRICTED_DIETS}
          label={(o: RestrictedDiet): string => t(`recipes.diets.${o}`)}
          value={draft.suitableForDiet}
          onChange={(suitableForDiet: RestrictedDiet[]): void => change({ suitableForDiet })}
        />
        <MultiSelect
          legend={t('preferences.allergens')}
          placeholder={t('preferences.chooseAllergens')}
          options={ALLERGENS}
          label={(o: Allergen): string => t(`recipes.allergens.${o}`)}
          value={draft.allergens}
          onChange={(allergens: Allergen[]): void => change({ allergens })}
        />
        <p className="text-small text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
      </SettingsCard>
      <SettingsCard title={t('measurement.legend')}>
        <MeasurementField
          hideLegend
          legend={t('measurement.legend')}
          value={draft.measurement}
          defaultLabel={t('measurement.followInstance', {
            value: t(`measurement.${instance.data?.defaultMeasurement ?? 'metric'}`),
          })}
          onChange={(measurement: Preferences['measurement']): void => change({ measurement })}
        />
      </SettingsCard>
      <PantryReminders />
      {save.isError ? (
        <div className="flex flex-col items-start gap-2">
          <FormError message={t('preferences.saveError')} />
          <Button type="button" variant="outline" className="h-11 px-4" onClick={(): void => save.mutate(draft)}>
            {t('preferences.retry')}
          </Button>
        </div>
      ) : null}
      <p role="status" className="text-small text-muted-foreground">
        {save.isPending ? t('preferences.saving') : save.isSuccess ? t('preferences.saved') : null}
      </p>
    </>
  );
}

/** What the signed-in cook eats and how they measure it. */
export function FoodPage(): ReactElement {
  const { t } = useTranslation();
  const prefs = usePreferences();
  return (
    <Page title={t('preferences.title')} tabs={<SectionTabs section="preferences" />}>
      {prefs.data ? (
        <FoodForm saved={prefs.data} />
      ) : prefs.isError ? (
        <LoadError message={t('preferences.loadError')} onRetry={() => void prefs.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-40 rounded-xl" />
          <SkeletonBlock className="h-40 rounded-xl" />
        </ContentSkeleton>
      )}
    </Page>
  );
}
