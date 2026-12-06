import { Link } from '@tanstack/react-router';
import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { useEnterApp, useInstance, useSignUp } from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';

/** `invite` is the `?invite=` token from an invite link. */
export function SignUpPage({ invite }: { readonly invite?: string | undefined }): ReactElement | null {
  const { t } = useTranslation();
  const instance = useInstance().data;
  const signUp = useSignUp();
  const enterApp = useEnterApp();
  if (!instance) return null;

  const footer = (
    <>
      <span className="text-sm text-muted-foreground">{t('auth.signUp.haveAccount')}</span>
      <Button asChild variant="ghost" className="h-11 px-2 underline underline-offset-4">
        <Link to="/sign-in">{t('auth.signIn.title')}</Link>
      </Button>
    </>
  );
  const blocked =
    instance.registration === 'single_user'
      ? t('auth.signUp.closed')
      : instance.registration === 'invite_only' && !invite
        ? t('auth.signUp.inviteOnly')
        : undefined;
  if (blocked) {
    return (
      <AuthCard title={t('auth.signUp.title')} footer={footer}>
        <p>{blocked}</p>
      </AuthCard>
    );
  }

  const email = signUp.variables?.email ?? '';
  if (signUp.isSuccess && !signUp.data?.token) {
    return (
      <AuthCard title={t('auth.signUp.title')} footer={footer}>
        <p role="status">{t('auth.signUp.checkEmail', { email })}</p>
      </AuthCard>
    );
  }

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const f = e.currentTarget;
    signUp.mutate(
      { name: field(f, 'name'), email: field(f, 'email'), password: field(f, 'password'), invite },
      { onSuccess: (data: { token: string | null }) => (data.token ? enterApp() : undefined) },
    );
  };

  return (
    <AuthCard title={t('auth.signUp.title')} footer={footer}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FormError message={authErrorMessage(signUp.error, t)} />
        <TextField name="name" autoComplete="name" required label={t('auth.name')} />
        <TextField name="email" type="email" autoComplete="email" required label={t('auth.email')} />
        <TextField
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
          label={t('auth.password')}
          hint={t('auth.passwordHint')}
        />
        <Button type="submit" className="h-11 w-full" disabled={signUp.isPending}>
          {signUp.isPending ? t('auth.signUp.pending') : t('auth.signUp.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
