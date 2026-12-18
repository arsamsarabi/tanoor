import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Captcha, FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { AuthError, useCreateAdmin, useInstance } from '@/hooks';
import { authErrorMessage, field } from '@/pages/auth';

const SETUP_CODE_ERRORS: ReadonlySet<string> = new Set(['WRONG_SETUP_CODE', 'SETUP_LOCKED']);

/** Step 1. On success the session appears and SetupPage moves on to the purpose step. */
export function AdminAccountStep(): ReactElement {
  const { t } = useTranslation();
  const create = useCreateAdmin();
  const siteKey = useInstance().data?.captchaSiteKey;
  const [captcha, setCaptcha] = useState('');
  // A wrong or locked setup code marks only the code field; any other failure marks the other fields.
  const codeError = create.error instanceof AuthError && SETUP_CODE_ERRORS.has(create.error.code ?? '');
  const invalid = Boolean(create.error) && !codeError;
  // Sign-up worked and sign-in didn't: retrying signs in, so the values must stay as they were.
  const locked = create.accountCreated;
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const f = e.currentTarget;
    create.mutate({
      name: field(f, 'name'),
      email: field(f, 'email'),
      password: field(f, 'password'),
      setupCode: field(f, 'code'),
      captcha,
    });
    setCaptcha('');
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormError message={authErrorMessage(create.error, t)} />
      {locked ? <p className="text-small text-muted-foreground">{t('setup.retryHint')}</p> : null}
      <TextField name="name" autoComplete="name" required readOnly={locked} invalid={invalid} label={t('auth.name')} />
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        required
        readOnly={locked}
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
        readOnly={locked}
        invalid={invalid}
        label={t('auth.password')}
        hint={t('auth.passwordHint')}
      />
      <TextField
        name="code"
        inputMode="numeric"
        pattern="\d{4}"
        autoComplete="one-time-code"
        required
        readOnly={locked}
        invalid={codeError}
        label={t('setup.code')}
        hint={t('setup.codeHint')}
      />
      {siteKey && !locked ? <Captcha key={create.submittedAt} siteKey={siteKey} onToken={setCaptcha} /> : null}
      <Button
        type="submit"
        className="h-11 w-full"
        disabled={create.isPending || Boolean(siteKey && !locked && !captcha)}
      >
        {create.isPending ? t('auth.signUp.pending') : t('setup.next')}
      </Button>
    </form>
  );
}
