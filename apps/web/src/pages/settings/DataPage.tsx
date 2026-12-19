import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page, SectionTabs } from '@/components';
import { ApiTokens } from './ApiTokens';
import { CookbookSection } from './CookbookSection';
import { ExportSection } from './ExportSection';
import { ImportSection } from './ImportSection';

/** What is yours to take away, and to bring back. */
export function DataPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('preferences.title')} tabs={<SectionTabs section="preferences" />}>
      <ExportSection />
      <CookbookSection />
      <ImportSection />
      <ApiTokens />
    </Page>
  );
}
