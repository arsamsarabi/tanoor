import { IconLock } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Usage, useInstanceSettings, useUpdateInstanceSettings, useUsage } from '@/hooks';
import { formatBytes, percentOf } from '@/services';

type Level = Usage['users']['level'];

function Meter({
  label,
  used,
  limit,
  level,
  percent,
}: {
  /** Of the limit; null when there is none, and then there is no bar. */
  readonly percent: number | null;
  readonly label: string;
  readonly used: string;
  readonly limit: string | null;
  readonly level: Level;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-label text-muted-foreground uppercase">{label}</dt>
      <dd className="text-body font-semibold tabular-nums">
        {limit === null ? t('usage.noLimit', { used }) : t('usage.of', { used, limit })}
      </dd>
      {percent === null ? null : (
        // The words above carry the figures; the bar only draws them.
        <dd aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(percent, 100)}%` }} />
        </dd>
      )}
      {level === 'ok' ? null : <dd className="text-small">{t(`usage.${level}`)}</dd>}
    </div>
  );
}

/** One-click lock: sign-ups off for everyone but the admin, who can still make accounts. Shown until it is on. */
export function LockSignUps(): ReactElement | null {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  const update = useUpdateInstanceSettings();
  if (!settings.data || settings.data.registration === 'single_user') return null;
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 self-start px-4"
        disabled={update.isPending}
        onClick={() => update.mutate({ registration: 'single_user' })}
      >
        <IconLock aria-hidden />
        {t('usage.lock')}
      </Button>
      {update.isError ? (
        <p role="alert" className="text-small">
          {t('usage.lockError')}
        </p>
      ) : null}
    </div>
  );
}

/** How many accounts and how much photo storage the instance uses, against its soft limits. Warns, never blocks. */
export function UsagePanel(): ReactElement {
  const { t } = useTranslation();
  const usage = useUsage();
  return (
    <SettingsCard title={t('usage.title')} description={t('usage.intro')}>
      {usage.data ? (
        <>
          <dl className="grid gap-6 sm:grid-cols-2">
            <Meter
              label={t('usage.accounts')}
              used={String(usage.data.users.used)}
              limit={usage.data.users.limit > 0 ? String(usage.data.users.limit) : null}
              level={usage.data.users.level}
              percent={percentOf(usage.data.users.used, usage.data.users.limit)}
            />
            <Meter
              label={t('usage.storage')}
              used={formatBytes(usage.data.storage.usedBytes)}
              limit={usage.data.storage.limitBytes > 0 ? formatBytes(usage.data.storage.limitBytes) : null}
              level={usage.data.storage.level}
              percent={percentOf(usage.data.storage.usedBytes, usage.data.storage.limitBytes)}
            />
          </dl>
          {percentOf(usage.data.users.used, usage.data.users.limit) === null &&
          percentOf(usage.data.storage.usedBytes, usage.data.storage.limitBytes) === null ? null : (
            <p className="text-small text-muted-foreground">{t('usage.limitsHint')}</p>
          )}
          <LockSignUps />
        </>
      ) : usage.isError ? (
        <LoadError message={t('usage.loadError')} onRetry={() => void usage.refetch()} />
      ) : (
        <SkeletonBlock className="h-16" />
      )}
    </SettingsCard>
  );
}
