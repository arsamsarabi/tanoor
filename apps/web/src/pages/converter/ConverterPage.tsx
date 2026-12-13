import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Converter, Page } from '@/components';

/** The kitchen converter on its own. Anyone can use it, signed in or not, online or off. */
export function ConverterPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('converter.title')}>
      <title>{t('converter.title')}</title>
      <p className="text-body text-muted-foreground">{t('converter.intro')}</p>
      <Converter />
    </Page>
  );
}
