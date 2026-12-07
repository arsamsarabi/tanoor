import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LabelFields } from '@/components';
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
      <p>{t('preferences.intro')}</p>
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
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess ? t('preferences.saved') : null}
        </p>
      </div>
    </form>
  );
}

/** The signed-in cook's diets and allergens. */
export function PreferencesPage(): ReactElement {
  const { t } = useTranslation();
  const prefs = usePreferences();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-12 pt-8">
      <h1 className="mb-6 font-heading text-2xl font-semibold tracking-tight">{t('preferences.title')}</h1>
      {prefs.data ? (
        <PreferencesForm saved={prefs.data} />
      ) : prefs.isError ? (
        <div className="flex flex-col gap-4">
          <FormError message={t('preferences.loadError')} />
          <div>
            <Button className="h-11 px-6" onClick={() => void prefs.refetch()}>
              {t('auth.errors.retry')}
            </Button>
          </div>
        </div>
      ) : (
        <p role="status">{t('auth.loading')}</p>
      )}
    </main>
  );
}
