import { Link } from '@tanstack/react-router';
import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { useResetPassword } from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';

interface ResetPasswordPageProps {
  /** From the emailed link; Better Auth sends `error=INVALID_TOKEN` instead when it is spent. */
  readonly token?: string | undefined;
  readonly error?: string | undefined;
}

export function ResetPasswordPage({ token, error }: ResetPasswordPageProps): ReactElement {
  const { t } = useTranslation();
  const reset = useResetPassword();
  const title = t('recovery.reset.title');
  const signIn = (
    <Button asChild variant="ghost" className="h-11 px-2 underline underline-offset-4">
      <Link to="/sign-in">{t('auth.signIn.title')}</Link>
    </Button>
  );

  if (!token || error) {
    return (
      <AuthCard title={title}>
        <FormError message={t('recovery.reset.badLink')} />
        <Button asChild className="h-11 w-full">
          <Link to="/forgot-password">{t('recovery.reset.askAgain')}</Link>
        </Button>
      </AuthCard>
    );
  }
  if (reset.isSuccess) {
    return (
      <AuthCard title={title} footer={signIn}>
        <p role="status">{t('recovery.reset.done')}</p>
      </AuthCard>
    );
  }

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    reset.mutate({ newPassword: field(e.currentTarget, 'password'), token });
  };

  return (
    <AuthCard title={title}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={authErrorMessage(reset.error, t)} />
        <TextField
          name="password"
          type="password"
          autoComplete="new-password"
          invalid={Boolean(reset.error)}
          minLength={10}
          maxLength={128}
          required
          label={t('recovery.reset.newPassword')}
          hint={t('auth.passwordHint')}
        />
        <Button type="submit" className="h-11 w-full" disabled={reset.isPending}>
          {reset.isPending ? t('recovery.reset.pending') : t('recovery.reset.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
