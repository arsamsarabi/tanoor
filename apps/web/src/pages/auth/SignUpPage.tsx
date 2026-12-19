import { Link } from '@tanstack/react-router';
import { type FormEvent, type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, Captcha, FormError, InstanceGate, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { type PublicInstance, useSignUp } from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';
import { SocialButtons } from './SocialButtons';

/** `invite` is the `?invite=` token from an invite link; `household` the `?household=` code from a household's. */
export function SignUpPage({
  invite,
  household,
}: {
  readonly invite?: string | undefined;
  readonly household?: string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const signUp = useSignUp();
  const [captcha, setCaptcha] = useState('');

  const footer = (
    <>
      <span className="text-small text-muted-foreground">{t('auth.signUp.haveAccount')}</span>
      <Button asChild variant="ghost" className="h-11 px-2 underline underline-offset-4">
        <Link to="/sign-in">{t('auth.signIn.title')}</Link>
      </Button>
    </>
  );
  const title = t('auth.signUp.title');
  const blockedMessage = (instance: PublicInstance): string | undefined =>
    instance.registration === 'single_user'
      ? t('auth.signUp.closed')
      : instance.registration === 'invite_only' && !invite && !household
        ? t('auth.signUp.inviteOnly')
        : undefined;

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const f = e.currentTarget;
    signUp.mutate({
      name: field(f, 'name'),
      email: field(f, 'email'),
      password: field(f, 'password'),
      invite,
      household,
      captcha,
    });
    setCaptcha('');
  };

  return (
    <InstanceGate title={title}>
      {(instance: PublicInstance): ReactNode => {
        const blocked = blockedMessage(instance);
        if (blocked) {
          return (
            <AuthCard title={title} footer={footer}>
              <p>{blocked}</p>
            </AuthCard>
          );
        }
        if (signUp.isSuccess && !signUp.data?.token) {
          return (
            <AuthCard title={title} footer={footer}>
              <p role="status">{t('auth.signUp.checkEmail', { email: signUp.variables?.email ?? '' })}</p>
            </AuthCard>
          );
        }
        const invalid = Boolean(signUp.error);
        return (
          <AuthCard title={title} footer={footer}>
            {instance.needsSetup ? null : (
              <SocialButtons providers={instance.socialProviders} invite={invite} household={household} />
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
              <FormError message={authErrorMessage(signUp.error, t)} />
              {household ? <p className="text-small">{t('auth.signUp.household')}</p> : null}
              <TextField name="name" autoComplete="name" required invalid={invalid} label={t('auth.name')} />
              <TextField
                name="email"
                type="email"
                autoComplete="email"
                required
                invalid={invalid}
                label={t('auth.email')}
              />
              <TextField
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                required
                invalid={invalid}
                label={t('auth.password')}
                hint={t('auth.passwordHint')}
              />
              {instance.captchaSiteKey ? (
                // A new widget for each attempt: its token is spent even when sign-up is refused.
                <Captcha key={signUp.submittedAt} siteKey={instance.captchaSiteKey} onToken={setCaptcha} />
              ) : null}
              <Button
                type="submit"
                className="h-11 w-full"
                disabled={signUp.isPending || Boolean(instance.captchaSiteKey && !captcha)}
              >
                {signUp.isPending ? t('auth.signUp.pending') : t('auth.signUp.submit')}
              </Button>
            </form>
          </AuthCard>
        );
      }}
    </InstanceGate>
  );
}
