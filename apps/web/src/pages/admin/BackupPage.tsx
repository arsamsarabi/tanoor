import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page, SectionTabs } from '@/components';
import { BackupPanel } from './BackupPanel';

/** Admin only: take this Tanoor away as one file, or put one back. */
export function BackupPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('nav.admin')} tabs={<SectionTabs section="admin" />}>
      <BackupPanel />
    </Page>
  );
}
