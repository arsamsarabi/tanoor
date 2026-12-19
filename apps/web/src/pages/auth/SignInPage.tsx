import { IconFingerprint } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type FormEvent, type ReactElement, type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, InstanceGate, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import {
  AuthError,
  autofillSupported,
  type PublicInstance,
  passkeysSupported,
  useAutofillPasskey,
  useSignIn,
  useSignInWithPasskey,
} from '@/hooks';
import { authErrorMessage } from './auth-error';
import { field } from './form-data';
import { oauthErrorMessage } from './oauth-error';
import { SocialButtons } from './SocialButtons';

/** The explicit passkey button, and passkey autofill on the email field where the browser has it. */
function PasskeySignIn(): ReactElement {
  const { t } = useTranslation();
  const signIn = useSignInWithPasskey();
  const { mutate: autofill } = useAutofillPasskey();
  useEffect(() => {
    let live = true;
    void autofillSupported().then((ok: boolean): void => {
      if (live && ok) autofill();
    });
    return (): void => {
      live = false;
    };
  }, [autofill]);
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full"
        disabled={signIn.isPending}
        onClick={() => signIn.mutate()}
      >
        <IconFingerprint aria-hidden />
        {t('auth.signIn.passkey')}
      </Button>
      {signIn.isError ? <FormError message={authErrorMessage(signIn.error, t)} /> : null}
    </div>
  );
}

/** `error` is the `?error=` code a provider sign-in came back with. */
export function SignInPage({ error: providerError }: { readonly error?: string | undefined } = {}): ReactElement {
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
      : (authErrorMessage(signIn.error, t) ?? oauthErrorMessage(providerError, t));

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
          <SocialButtons providers={instance.socialProviders} />
          <form onSubmit={submit} className="flex flex-col gap-4">
            <FormError message={error} />
            <TextField
              name="email"
              type="email"
              autoComplete={instance.passkeys && passkeysSupported() ? 'email webauthn' : 'email'}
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
          {instance.passkeys && passkeysSupported() ? <PasskeySignIn /> : null}
        </AuthCard>
      )}
    </InstanceGate>
  );
}
