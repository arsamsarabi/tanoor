import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useInstance, useSession, useSignOut } from '@/hooks';
import { FormError } from './form-error';
import { UserMenu } from './user-menu';

export function AppHeader(): ReactElement {
  const { t } = useTranslation();
  const instance = useInstance().data;
  const session = useSession().data;
  const signOut = useSignOut();

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
      <Link
        to="/"
        className="inline-flex h-11 items-center gap-3 rounded-lg px-1 text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <img alt={t('nav.home')} className="h-8 w-auto" src="/images/dark/logo-hat.png" />
        {/* An instance renamed at setup shows its own name beside the Tanoor mark. */}
        {instance && instance.name === t('nav.home') ? (
          <span className="font-heading text-lg font-semibold">{t('nav.home')}</span>
        ) : null}
        {instance && instance.name !== t('nav.home') ? (
          <span className="font-heading text-lg font-semibold">{instance.name}</span>
        ) : null}
      </Link>
      {session ? (
        <UserMenu session={session} onSignOut={() => signOut.mutate()} signingOut={signOut.isPending} />
      ) : (
        <Button asChild variant="ghost" className="h-11 px-3">
          <Link to="/sign-in">{t('auth.signIn.title')}</Link>
        </Button>
      )}
      {signOut.isError ? (
        <div className="w-full">
          <FormError message={t('auth.errors.signOut')} />
        </div>
      ) : null}
    </header>
  );
}
