import { IconKey, IconTrash } from '@tabler/icons-react';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError, LoadError } from '@/components';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  type ApiToken,
  type ApiTokens as ApiTokensData,
  useApiTokens,
  useCreateApiToken,
  useFocusAfterConfirm,
  useRevokeApiToken,
} from '@/hooks';
import { formatDay } from '@/services';

type Scope = ApiToken['scopes'][number];

const EXPIRIES = [30, 90, 365] as const;
const DAY_MS = 86_400_000;

/** The lifetimes on offer: the usual ones the operator allows, or the longest allowed when it is shorter than all. */
export const expiryChoices = (maxDays: number): number[] => {
  const fit = EXPIRIES.filter((d: number) => d <= maxDays);
  return fit.length ? fit : [maxDays];
};

/** i18next reads a colon as a namespace, so `recipes:read` is `recipesRead` in the locale file. */
const scopeKey = (scope: string): string => scope.replace(/:(\w)/, (_m: string, c: string) => c.toUpperCase());

const day = (iso: string): string => formatDay(iso.slice(0, 10), { dateStyle: 'medium' });

function TokenRow({
  token,
  onRevoke,
}: {
  readonly token: ApiToken;
  readonly onRevoke: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const row = useRef<HTMLLIElement>(null);
  const focus = useFocusAfterConfirm(() => row.current);
  const ended = token.revokedAt
    ? t('apiTokens.revokedOn', { date: day(token.revokedAt) })
    : token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now()
      ? t('apiTokens.expiredOn', { date: day(token.expiresAt) })
      : null;
  return (
    <li
      ref={row}
      tabIndex={-1}
      className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-2 outline-none first:border-t-0"
    >
      <div className="min-w-0 text-small">
        <p className="break-words font-medium">
          {token.name} <span className="font-mono text-muted-foreground">{token.prefix}…</span>
        </p>
        <p className="text-muted-foreground">
          {token.scopes.join(', ')} ·{' '}
          {ended ??
            (token.expiresAt
              ? t('apiTokens.expiresOn', { date: day(token.expiresAt) })
              : t('apiTokens.neverExpires'))}{' '}
          · {token.lastUsedAt ? t('apiTokens.used', { date: day(token.lastUsedAt) }) : t('apiTokens.unused')}
        </p>
      </div>
      {token.revokedAt ? null : (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="destructive"
              className="h-11 px-4"
              aria-label={t('apiTokens.revokeLabel', { name: token.name })}
            >
              <IconTrash aria-hidden />
              {t('apiTokens.revoke')}
            </Button>
          </AlertDialogTrigger>
          {/* The Revoke button goes away with the token, so focus moves to its row instead of being dropped. */}
          <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('apiTokens.revokeTitle', { name: token.name })}</AlertDialogTitle>
              <AlertDialogDescription>{t('apiTokens.revokeBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4">{t('apiTokens.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className="h-11 px-4"
                onClick={() => {
                  focus.confirm();
                  onRevoke(token.id);
                }}
              >
                {t('apiTokens.revoke')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

/** Personal access tokens. A new secret exists only in this component until the page is left. */
function ApiTokensCard({ data }: { readonly data: ApiTokensData }): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const choices = expiryChoices(data.maxDays);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<Scope[]>(data.grantableScopes.filter((x: Scope) => x === 'recipes:read'));
  const [days, setDays] = useState<number>(choices.includes(365) ? 365 : (choices.at(-1) ?? 30));
  const create = useCreateApiToken();
  const revoke = useRevokeApiToken();
  const live = data.tokens.filter(
    (k: ApiToken) => !k.revokedAt && (!k.expiresAt || new Date(k.expiresAt) > new Date()),
  );
  const full = live.length >= data.maxLive;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    create.mutate(
      { name: name.trim(), scopes, expiresAt: new Date(Date.now() + days * DAY_MS).toISOString() },
      { onSuccess: () => setName('') },
    );
  };
  const toggle = (scope: Scope, on: boolean): void =>
    setScopes((now: Scope[]) => (on ? [...now, scope] : now.filter((s: Scope) => s !== scope)));

  return (
    <SettingsCard title={t('apiTokens.title')} description={t('apiTokens.body')}>
      {data.tokens.length ? (
        <ul className="flex flex-col">
          {data.tokens.map((k: ApiToken) => (
            <TokenRow key={k.id} token={k} onRevoke={(gone: string): void => revoke.mutate(gone)} />
          ))}
        </ul>
      ) : (
        <p className="text-small text-muted-foreground">{t('apiTokens.none')}</p>
      )}
      {revoke.isError ? <FormError message={t('apiTokens.revokeError')} /> : null}
      {data.enabled ? (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-name`}>{t('apiTokens.name')}</Label>
            <Input
              id={`${id}-name`}
              value={name}
              required
              maxLength={60}
              autoComplete="off"
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
            />
          </div>
          <fieldset className="flex flex-col gap-4">
            <legend className="text-small font-medium">{t('apiTokens.scopes')}</legend>
            {(['read', 'write'] as const).map((kind) => {
              const group = data.grantableScopes.filter((x: Scope) => x.endsWith(`:${kind}`));
              if (!group.length) return null;
              return (
                <div key={kind} className="flex flex-col gap-2">
                  <p className="text-small font-medium text-muted-foreground">{t(`apiTokens.group.${kind}`)}</p>
                  {kind === 'write' ? <p className="text-small">{t('apiTokens.writeNote')}</p> : null}
                  {group.map((scope: Scope) => (
                    <div key={scope} className="flex min-h-11 items-center gap-3">
                      <Checkbox
                        id={`${id}-${scope}`}
                        checked={scopes.includes(scope)}
                        onCheckedChange={(v: boolean | 'indeterminate'): void => toggle(scope, v === true)}
                      />
                      <Label htmlFor={`${id}-${scope}`} className="flex flex-col items-start gap-0.5">
                        <span className="font-mono">{scope}</span>
                        <span className="text-small font-normal text-muted-foreground">
                          {t(`apiTokens.scope.${scopeKey(scope)}`)}
                        </span>
                      </Label>
                    </div>
                  ))}
                </div>
              );
            })}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-expiry`}>{t('apiTokens.expiry')}</Label>
            <Select value={String(days)} onValueChange={(v: string): void => setDays(Number(v))}>
              <SelectTrigger id={`${id}-expiry`} className="w-full sm:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {choices.map((d: number) => (
                  <SelectItem key={d} value={String(d)}>
                    {t(`apiTokens.days${d === 1 ? 'One' : 'Other'}`, { count: d })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Button type="submit" className="h-11 px-5" disabled={create.isPending || full || scopes.length === 0}>
              <IconKey aria-hidden />
              {t('apiTokens.create')}
            </Button>
          </div>
          {full ? (
            <p className="text-small text-muted-foreground">
              {t(`apiTokens.full${data.maxLive === 1 ? 'One' : 'Other'}`, { count: data.maxLive })}
            </p>
          ) : null}
          {create.isError ? <FormError message={create.error.message || t('apiTokens.createError')} /> : null}
        </form>
      ) : (
        <p className="text-small text-muted-foreground">{t('apiTokens.off')}</p>
      )}
      {create.data ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3" role="status">
          <p className="text-small font-medium">{t('apiTokens.once')}</p>
          <CopyLinkField url={create.data.secret} label={t('apiTokens.secret')} action={t('apiTokens.copy')} />
        </div>
      ) : null}
    </SettingsCard>
  );
}

export function ApiTokens(): ReactElement | null {
  const { t } = useTranslation();
  const { data, isError, refetch } = useApiTokens();
  if (data) return <ApiTokensCard data={data} />;
  return isError ? <LoadError message={t('apiTokens.loadError')} onRetry={(): void => void refetch()} /> : null;
}
