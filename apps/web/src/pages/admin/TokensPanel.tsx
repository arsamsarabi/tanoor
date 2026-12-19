import { IconTrash } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { SkeletonBlock } from '@/components/smoothui/content-skeleton';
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
import {
  type AdminApiToken,
  type AdminTokenSort,
  useAdminApiTokens,
  useFocusAfterConfirm,
  useRevokeAnyApiToken,
} from '@/hooks';
import { formatDay } from '@/services';

const PAGE = 10;
const day = (iso: string): string => formatDay(iso.slice(0, 10), { dateStyle: 'medium' });

function state(k: AdminApiToken, t: TFunction): string {
  if (k.revokedAt) return t('adminTokens.revoked', { date: day(k.revokedAt) });
  if (k.expiresAt && new Date(k.expiresAt).getTime() <= Date.now())
    return t('adminTokens.expired', { date: day(k.expiresAt) });
  return t('adminTokens.live');
}

function Row({
  token,
  onRevoke,
}: {
  readonly token: AdminApiToken;
  readonly onRevoke: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const row = useRef<HTMLLIElement>(null);
  const focus = useFocusAfterConfirm(() => row.current);
  const ended =
    Boolean(token.revokedAt) || Boolean(token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now());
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
          {token.ownerName}
          {token.ownerHandle ? ` (@${token.ownerHandle})` : ''} · {token.scopes.join(', ')}
        </p>
        <p className="text-muted-foreground">
          {state(token, t)} ·{' '}
          {token.lastUsedAt ? t('adminTokens.used', { date: day(token.lastUsedAt) }) : t('adminTokens.unused')} ·{' '}
          {t('adminTokens.requests', { today: String(token.requestsToday), minute: String(token.requestsThisMinute) })}
        </p>
      </div>
      {ended ? null : (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="destructive"
              className="h-11 px-4"
              aria-label={t('adminTokens.revokeLabel', { name: token.name, owner: token.ownerName })}
            >
              <IconTrash aria-hidden />
              {t('adminTokens.revoke')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('adminTokens.revokeTitle', { name: token.name, owner: token.ownerName })}
              </AlertDialogTitle>
              <AlertDialogDescription>{t('adminTokens.revokeBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4">{t('adminTokens.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className="h-11 px-4"
                onClick={() => {
                  focus.confirm();
                  onRevoke(token.id);
                }}
              >
                {t('adminTokens.revoke')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

/** Admin only: every API token on the instance with its owner and use, newest first or busiest today, and a revoke switch. */
export function TokensPanel(): ReactElement {
  const { t } = useTranslation();
  const [sort, setSort] = useState<AdminTokenSort>('recent');
  const [offset, setOffset] = useState(0);
  const list = useAdminApiTokens(sort, offset, PAGE);
  const revoke = useRevokeAnyApiToken();
  const pick = (next: AdminTokenSort): void => {
    setSort(next);
    setOffset(0);
  };
  const total = list.data?.total ?? 0;
  return (
    <SettingsCard title={t('adminTokens.title')} description={t('adminTokens.intro')}>
      <div className="flex flex-wrap gap-2">
        {(['recent', 'usage'] as const).map((s) => (
          <Button
            key={s}
            type="button"
            variant={sort === s ? 'default' : 'outline'}
            className="h-11 px-4"
            aria-pressed={sort === s}
            onClick={() => pick(s)}
          >
            {t(`adminTokens.sort.${s}`)}
          </Button>
        ))}
      </div>
      {list.data ? (
        <>
          {list.data.items.length ? (
            <ul className="flex flex-col">
              {list.data.items.map((k: AdminApiToken) => (
                <Row key={k.id} token={k} onRevoke={(id: string): void => revoke.mutate(id)} />
              ))}
            </ul>
          ) : (
            <p className="text-small text-muted-foreground">
              {t(sort === 'usage' ? 'adminTokens.noneToday' : 'adminTokens.none')}
            </p>
          )}
          {revoke.isError ? (
            <p role="alert" className="text-small">
              {t('adminTokens.revokeError')}
            </p>
          ) : null}
          {total > PAGE ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 px-4"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE))}
              >
                {t('adminTokens.previous')}
              </Button>
              <span className="text-small text-muted-foreground tabular-nums">
                {t('adminTokens.range', {
                  from: String(offset + 1),
                  to: String(Math.min(offset + PAGE, total)),
                  total: String(total),
                })}
              </span>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-4"
                disabled={offset + PAGE >= total}
                onClick={() => setOffset(offset + PAGE)}
              >
                {t('adminTokens.next')}
              </Button>
            </div>
          ) : null}
        </>
      ) : list.isError ? (
        <LoadError message={t('adminTokens.loadError')} onRetry={() => void list.refetch()} />
      ) : (
        <SkeletonBlock className="h-16" />
      )}
    </SettingsCard>
  );
}
