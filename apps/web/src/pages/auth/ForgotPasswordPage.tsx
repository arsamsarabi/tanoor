import { Link } from '@tanstack/react-router';
import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { useRequestPasswordReset } from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';

export function ForgotPasswordPage(): ReactElement {
  const { t } = useTranslation();
  const request = useRequestPasswordReset();
  const footer = (
    <Button asChild variant="ghost" className="h-11 px-2 underline underline-offset-4">
      <Link to="/sign-in">{t('recovery.forgot.back')}</Link>
    </Button>
  );

  if (request.isSuccess) {
    // The same message whatever the address, so it can't be used to find out who has an account.
    return (
      <AuthCard title={t('recovery.forgot.title')} footer={footer}>
        <p role="status">{t('recovery.forgot.sent', { email: request.variables })}</p>
      </AuthCard>
    );
  }

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    request.mutate(field(e.currentTarget, 'email'));
  };

  return (
    <AuthCard title={t('recovery.forgot.title')} footer={footer}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-small text-muted-foreground">{t('recovery.forgot.intro')}</p>
        <FormError message={authErrorMessage(request.error, t)} />
        <TextField
          name="email"
          type="email"
          autoComplete="email"
          invalid={Boolean(request.error)}
          required
          label={t('auth.email')}
        />
        <Button type="submit" className="h-11 w-full" disabled={request.isPending}>
          {request.isPending ? t('recovery.forgot.pending') : t('recovery.forgot.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
