import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { useRefreshSessionOnMount, useSession } from '@/hooks';

/** Where the confirmation link lands. Better Auth has already checked the token and, if it was good, signed the user in. */
export function VerifyEmailPage({ error }: { readonly error?: string | undefined }): ReactElement {
  const { t } = useTranslation();
  useRefreshSessionOnMount(!error);
  const verified = useSession().data?.user.emailVerified === true;
  return (
    <AuthCard title={t('recovery.verify.title')}>
      {error ? (
        <>
          <FormError message={t('recovery.verify.bad')} />
          <Button asChild className="h-11 w-full">
            <Link to="/sign-in">{t('recovery.verify.signIn')}</Link>
          </Button>
        </>
      ) : (
        <>
          <p role="status">{verified ? t('recovery.verify.ok') : t('recovery.verify.waiting')}</p>
          <Button asChild className="h-11 w-full">
            <Link to="/">{t('recovery.verify.continue')}</Link>
          </Button>
        </>
      )}
    </AuthCard>
  );
}
