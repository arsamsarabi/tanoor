import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page, SectionTabs } from '@/components';
import { useInstanceSettings } from '@/hooks';
import { InvitesPanel } from './InvitesPanel';
import { SettingsSection } from './SettingsSection';
import { TokensPanel } from './TokensPanel';
import { UsagePanel } from './UsagePanel';

/** Admin only: who can sign up, the invite links, how full this Tanoor is, and the API tokens people made. */
export function PeoplePage(): ReactElement {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  return (
    <Page title={t('nav.admin')} tabs={<SectionTabs section="admin" />}>
      <SettingsSection part="registration" />
      {settings.data?.registration === 'invite_only' ? <InvitesPanel /> : null}
      {settings.data ? <UsagePanel /> : null}
      <TokensPanel />
    </Page>
  );
}
