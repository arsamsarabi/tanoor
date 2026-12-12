import { Link, useRouterState } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useInstance, useSession, useSignOut } from '@/hooks';
import { FormError } from './form-error';
import { Logo } from './logo';
import { UserMenu } from './user-menu';

export function AppHeader(): ReactElement {
  const { t } = useTranslation();
  const instance = useInstance().data;
  const session = useSession().data;
  const signOut = useSignOut();
  // These pages already lead with sign-in, so a second Sign in beside them is noise.
  const onEntryPage = useRouterState({
    select: (s: { location: { pathname: string } }): boolean =>
      ['/', '/sign-in', '/sign-up'].includes(s.location.pathname),
  });

  return (
    <header className="border-b">
      {/* Lined up with the widest page (the grid): the border runs full width, the row does not. */}
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-2 md:px-8">
        <Link
          to="/"
          className="-ms-1 inline-flex h-11 items-center gap-3 rounded-lg px-1 text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <Logo alt={t('nav.home')} className="h-8 w-auto" />
          {/* The instance's name beside the mark: Tanoor, or the name chosen at setup. */}
          {instance ? <span className="font-heading text-lg font-semibold">{instance.name}</span> : null}
        </Link>
        {session ? (
          <UserMenu session={session} onSignOut={() => signOut.mutate()} signingOut={signOut.isPending} />
        ) : onEntryPage ? null : (
          <Button asChild variant="ghost" className="h-11 px-3">
            <Link to="/sign-in">{t('auth.signIn.title')}</Link>
          </Button>
        )}
        {signOut.isError ? (
          <div className="w-full">
            <FormError message={t('auth.errors.signOut')} />
          </div>
        ) : null}
      </div>
    </header>
  );
}
