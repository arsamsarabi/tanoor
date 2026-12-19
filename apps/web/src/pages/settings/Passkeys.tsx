import { IconFingerprint, IconTrash } from '@tabler/icons-react';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError } from '@/components';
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
import {
  type Passkey,
  passkeysSupported,
  useAddPasskey,
  useDeletePasskey,
  useFocusAfterConfirm,
  useInstance,
  usePasskeys,
} from '@/hooks';
import { formatDay } from '@/services';

function PasskeyRow({
  passkey,
  onRemove,
  onGone,
}: {
  readonly passkey: Passkey;
  readonly onRemove: (id: string) => void;
  /** Where focus goes once the row, and its Remove button, are gone. */
  readonly onGone: () => HTMLElement | null;
}): ReactElement {
  const { t } = useTranslation();
  const focus = useFocusAfterConfirm(onGone);
  const name = passkey.name || t('passkeys.unnamed');
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0">
      <div className="min-w-0 text-small">
        <p className="break-words font-medium">{name}</p>
        <p className="text-muted-foreground">
          {passkey.createdAt
            ? t('passkeys.added', {
                date: formatDay(new Date(passkey.createdAt).toISOString().slice(0, 10), { dateStyle: 'medium' }),
              })
            : null}
        </p>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="destructive"
            className="h-11 px-4"
            aria-label={t('passkeys.removeLabel', { name })}
          >
            <IconTrash aria-hidden />
            {t('passkeys.remove')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('passkeys.removeTitle', { name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('passkeys.removeBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('passkeys.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 px-4"
              onClick={() => {
                focus.confirm();
                onRemove(passkey.id);
              }}
            >
              {t('passkeys.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/** Passkeys on this account: list, add (with a name) and remove. Hidden when the operator turned them off. */
export function Passkeys(): ReactElement | null {
  const { t } = useTranslation();
  const id = useId();
  const instance = useInstance();
  const on = Boolean(instance.data?.passkeys);
  const { data, isError, refetch } = usePasskeys(on);
  const add = useAddPasskey();
  const remove = useDeletePasskey();
  const [name, setName] = useState('');
  const nameField = useRef<HTMLInputElement>(null);
  if (!on) return null;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    add.mutate(name.trim(), { onSuccess: () => setName('') });
  };
  return (
    <SettingsCard title={t('passkeys.title')} description={t('passkeys.intro')}>
      {data?.length ? (
        <ul className="flex flex-col">
          {data.map((p: Passkey) => (
            <PasskeyRow
              key={p.id}
              passkey={p}
              onRemove={(gone: string): void => remove.mutate(gone)}
              onGone={(): HTMLElement | null => nameField.current}
            />
          ))}
        </ul>
      ) : isError ? (
        <LoadError message={t('passkeys.loadError')} onRetry={(): void => void refetch()} />
      ) : data ? (
        <p className="text-small text-muted-foreground">{t('passkeys.none')}</p>
      ) : null}
      {remove.isError ? (
        <FormError
          message={remove.error.code === 'LAST_SIGN_IN_METHOD' ? remove.error.message : t('passkeys.removeError')}
        />
      ) : null}
      {passkeysSupported() ? (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-name`}>{t('passkeys.name')}</Label>
            <Input
              ref={nameField}
              id={`${id}-name`}
              value={name}
              maxLength={60}
              autoComplete="off"
              placeholder={t('passkeys.namePlaceholder')}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
            />
          </div>
          <div>
            <Button type="submit" className="h-11 px-5" disabled={add.isPending}>
              <IconFingerprint aria-hidden />
              {t('passkeys.add')}
            </Button>
          </div>
          {add.isError ? <FormError message={t('passkeys.addError')} /> : null}
        </form>
      ) : (
        <p className="text-small text-muted-foreground">{t('passkeys.unsupported')}</p>
      )}
    </SettingsCard>
  );
}
