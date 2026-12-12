import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { RecipePlaceholder } from '@/components';
import { Button } from '@/components/ui/button';

/** What a signed-out visitor sees: the name, one line, and the way in. */
export function HomePage(): ReactElement {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-[70svh] max-w-2xl flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <RecipePlaceholder
        seed="tanoor"
        shape="wide"
        sizes="(min-width: 672px) 624px, 100vw"
        className="aspect-video w-full rounded-xl"
      />
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-display md:text-display-md">{t('home.title')}</h1>
        <p className="text-body text-muted-foreground md:text-step">{t('home.tagline')}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild className="h-11 px-6">
          <Link to="/sign-in">{t('auth.signIn.submit')}</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 px-6">
          <Link to="/sign-up">{t('auth.signIn.createAccount')}</Link>
        </Button>
      </div>
    </main>
  );
}
