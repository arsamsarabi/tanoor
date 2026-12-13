import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page, SectionTabs } from '@/components';
import { SettingsSection } from './SettingsSection';

/** Admin only (the route's guard sends everyone else home): this Tanoor's name and how it behaves. */
export function InstanceSettingsPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('nav.admin')} tabs={<SectionTabs section="admin" />}>
      <SettingsSection part="general" />
    </Page>
  );
}
