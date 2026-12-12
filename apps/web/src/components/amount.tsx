import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * An ingredient amount. A converted one reads "about 240 ml", with what the author wrote in its tooltip and
 * for screen readers, so a figure is never presented as exact or loses its source.
 */
export function Amount({ text, authored }: { readonly text: string; readonly authored: string | null }): ReactElement {
  const { t } = useTranslation();
  if (authored === null) return <>{text}</>;
  return (
    <span title={t('recipes.view.writtenAs', { amount: authored })}>
      <span aria-hidden>≈ </span>
      <span className="sr-only">{t('recipes.view.about')} </span>
      {text}
      <span className="sr-only"> ({t('recipes.view.writtenAs', { amount: authored })})</span>
    </span>
  );
}
