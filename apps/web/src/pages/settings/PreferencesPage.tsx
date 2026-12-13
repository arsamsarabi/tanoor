import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page, PalettePicker, SectionTabs } from '@/components';
import { SettingsCard } from '@/components/settings-card';

/** How Tanoor looks in this browser. */
export function PreferencesPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('preferences.title')} tabs={<SectionTabs section="preferences" />}>
      <SettingsCard title={t('preferences.colours.title')} description={t('preferences.colours.hint')}>
        <PalettePicker />
      </SettingsCard>
    </Page>
  );
}
