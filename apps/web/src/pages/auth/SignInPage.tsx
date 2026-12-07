import { Link } from '@tanstack/react-router';
import type { FormEvent, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, InstanceGate, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { AuthError, type PublicInstance, useSignIn } from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';

export function SignInPage(): ReactElement {
  const { t } = useTranslation();
  const signIn = useSignIn();

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    signIn.mutate({ email: field(e.currentTarget, 'email'), password: field(e.currentTarget, 'password') });
  };
  // 403 means the email is not confirmed yet; Better Auth has sent a fresh link.
  const error =
    signIn.error instanceof AuthError && signIn.error.status === 403
      ? t('auth.errors.unverified')
      : authErrorMessage(signIn.error, t);

  return (
    <InstanceGate title={t('auth.signIn.title')}>
      {(instance: PublicInstance): ReactNode => (
        <AuthCard
          title={t('auth.signIn.title')}
          footer={
            instance.registration === 'single_user' ? undefined : (
              <>
                <span className="text-small text-muted-foreground">{t('auth.signIn.noAccount')}</span>
                <Button asChild variant="ghost" className="h-11 px-2 underline underline-offset-4">
                  <Link to="/sign-up">{t('auth.signIn.createAccount')}</Link>
                </Button>
              </>
            )
          }
        >
          <form onSubmit={submit} className="flex flex-col gap-4">
            <FormError message={error} />
            <TextField
              name="email"
              type="email"
              autoComplete="email"
              invalid={Boolean(error)}
              required
              label={t('auth.email')}
            />
            <TextField
              name="password"
              type="password"
              autoComplete="current-password"
              invalid={Boolean(error)}
              required
              label={t('auth.password')}
            />
            <Button type="submit" className="h-11 w-full" disabled={signIn.isPending}>
              {signIn.isPending ? t('auth.signIn.pending') : t('auth.signIn.submit')}
            </Button>
            {instance.passwordReset ? (
              <Button asChild variant="ghost" className="h-11 underline underline-offset-4">
                <Link to="/forgot-password">{t('auth.signIn.forgot')}</Link>
              </Button>
            ) : null}
          </form>
        </AuthCard>
      )}
    </InstanceGate>
  );
}
