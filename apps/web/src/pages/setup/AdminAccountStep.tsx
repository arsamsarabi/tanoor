import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { AuthError, useCreateAdmin } from '@/hooks';
import { authErrorMessage, field } from '@/pages/auth';

/** Step 1. On success the session appears and SetupPage moves on to the purpose step. */
export function AdminAccountStep(): ReactElement {
  const { t } = useTranslation();
  const create = useCreateAdmin();
  // A wrong or locked setup code marks only the code field; any other failure marks the other fields.
  const codeError = create.error instanceof AuthError && /setup code/i.test(create.error.message);
  const invalid = Boolean(create.error) && !codeError;
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const f = e.currentTarget;
    create.mutate({
      name: field(f, 'name'),
      email: field(f, 'email'),
      password: field(f, 'password'),
      setupCode: field(f, 'code'),
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormError message={authErrorMessage(create.error, t)} />
      <TextField name="name" autoComplete="name" required invalid={invalid} label={t('auth.name')} />
      <TextField name="email" type="email" autoComplete="email" required invalid={invalid} label={t('auth.email')} />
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
      <TextField
        name="code"
        inputMode="numeric"
        pattern="\d{4}"
        autoComplete="one-time-code"
        required
        invalid={codeError}
        label={t('setup.code')}
        hint={t('setup.codeHint')}
      />
      <Button type="submit" className="h-11 w-full" disabled={create.isPending}>
        {create.isPending ? t('auth.signUp.pending') : t('setup.next')}
      </Button>
    </form>
  );
}
