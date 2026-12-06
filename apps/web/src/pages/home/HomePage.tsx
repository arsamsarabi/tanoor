import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

export function HomePage(): ReactElement {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-[70svh] max-w-2xl flex-col justify-center gap-2 px-6">
      <h1 className="font-heading text-4xl font-semibold tracking-tight">{t('home.title')}</h1>
      <p className="text-muted-foreground text-lg">{t('home.tagline')}</p>
    </main>
  );
}
