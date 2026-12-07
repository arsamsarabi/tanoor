import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { isAdmin, useInstance, useSession, useSignOut } from '@/hooks';
import { FormError } from './form-error';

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
      <nav aria-label={t('nav.label')} className="flex items-center gap-2">
        {session ? (
          <>
            <span className="hidden text-sm text-muted-foreground sm:inline">{session.user.name}</span>
            <Button asChild variant="ghost" className="h-11 px-3">
              <Link to="/recipes">{t('nav.recipes')}</Link>
            </Button>
            <Button asChild variant="ghost" className="h-11 px-3">
              <Link to="/settings/preferences">{t('nav.preferences')}</Link>
            </Button>
            {isAdmin(session) ? (
              <Button asChild variant="ghost" className="h-11 px-3">
                <Link to="/admin/instance">{t('nav.admin')}</Link>
              </Button>
            ) : null}
            <Button
              variant="outline"
              className="h-11 px-3"
              disabled={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              {t('auth.signOut')}
            </Button>
          </>
        ) : (
          <Button asChild variant="ghost" className="h-11 px-3">
            <Link to="/sign-in">{t('auth.signIn.title')}</Link>
          </Button>
        )}
      </nav>
      {signOut.isError ? (
        <div className="w-full">
          <FormError message={t('auth.errors.signOut')} />
        </div>
      ) : null}
    </header>
  );
}
