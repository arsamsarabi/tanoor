import { IconKey, IconTrash } from '@tabler/icons-react';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type CalendarConnections, useCreateAppPassword, useRevokeAppPassword } from '@/hooks';
import { formatDay } from '@/services';

type AppPassword = CalendarConnections['appPasswords'][number];

function PasswordRow({
  password,
  onRevoke,
}: {
  readonly password: AppPassword;
  readonly onRevoke: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const used = password.lastUsedAt
    ? t('calendarConnect.passwords.used', {
        date: formatDay(password.lastUsedAt.slice(0, 10), { dateStyle: 'medium' }),
      })
    : t('calendarConnect.passwords.unused');
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0">
      <div className="min-w-0 text-small">
        <p className="break-words font-medium">{password.name}</p>
        <p className="text-muted-foreground">
          {t('calendarConnect.passwords.created', {
            date: formatDay(password.dateCreated.slice(0, 10), { dateStyle: 'medium' }),
          })}{' '}
          · {used}
        </p>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="destructive"
            className="h-11 px-4"
            aria-label={t('calendarConnect.passwords.revokeLabel', { name: password.name })}
          >
            <IconTrash aria-hidden />
            {t('calendarConnect.passwords.revoke')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('calendarConnect.passwords.revokeTitle', { name: password.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('calendarConnect.passwords.revokeBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('calendarConnect.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={() => onRevoke(password.id)}>
              {t('calendarConnect.passwords.revoke')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** One password per app or device. A new one exists only in this component until the page is left. */
export function AppPasswords({ passwords }: { readonly passwords: readonly AppPassword[] }): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [name, setName] = useState('');
  const create = useCreateAppPassword();
  const revoke = useRevokeAppPassword();
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (name.trim()) create.mutate(name.trim(), { onSuccess: () => setName('') });
  };
  return (
    <SettingsCard title={t('calendarConnect.passwords.title')}>
      {passwords.length ? (
        <ul className="flex flex-col">
          {passwords.map((p: AppPassword) => (
            <PasswordRow key={p.id} password={p} onRevoke={(gone: string): void => revoke.mutate(gone)} />
          ))}
        </ul>
      ) : (
        <p className="text-small text-muted-foreground">{t('calendarConnect.passwords.none')}</p>
      )}
      {revoke.isError ? <FormError message={t('calendarConnect.passwords.revokeError')} /> : null}
      <form className="flex flex-col gap-2" onSubmit={submit}>
        <Label htmlFor={id}>{t('calendarConnect.passwords.name')}</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={id}
            value={name}
            required
            maxLength={60}
            autoComplete="off"
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
            className="min-w-48 flex-1"
          />
          <Button type="submit" className="h-11 px-5" disabled={create.isPending}>
            <IconKey aria-hidden />
            {t('calendarConnect.passwords.create')}
          </Button>
        </div>
        {create.isError ? (
          <FormError message={create.error.message || t('calendarConnect.passwords.createError')} />
        ) : null}
      </form>
      {create.data ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="text-small">{t('calendarConnect.passwords.once')}</p>
          <CopyLinkField
            url={create.data}
            label={t('calendarConnect.passwords.password')}
            action={t('calendarConnect.passwords.copy')}
          />
        </div>
      ) : null}
    </SettingsCard>
  );
}
