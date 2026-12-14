import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, FormError, LoadError, Page } from '@/components';
import { HouseholdAvatar } from '@/components/household-avatar';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type Household, useAcceptHouseholdInvite, useCreateHousehold, useHouseholds } from '@/hooks';
import { householdError } from './household-error';
import { NameRow } from './NameRow';

/** Your households, starting one, and joining one with a code. */
export function HouseholdsPage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const households = useHouseholds();
  const create = useCreateHousehold();
  const accept = useAcceptHouseholdInvite();
  const open = (h: Household, done: () => void): void => {
    done();
    void navigate({ to: '/households/$householdId', params: { householdId: h.id } });
  };
  return (
    <Page title={t('households.title')}>
      <p className="text-body">{t('households.intro')}</p>
      {households.data ? (
        households.data.length ? (
          <ul className="flex flex-col divide-y rounded-xl border">
            {households.data.map((h: Household) => (
              <li key={h.id} className="flex items-center gap-3 p-3">
                <HouseholdAvatar name={h.name} image={h.image} className="size-11" />
                <div className="flex min-w-0 flex-col">
                  <Link
                    to="/households/$householdId"
                    params={{ householdId: h.id }}
                    className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    {h.name}
                  </Link>
                  <span className="text-small text-muted-foreground">
                    {t(`households.role.${h.roleName}`)} ·{' '}
                    {t(`households.people${h.memberCount === 1 ? 'One' : 'Other'}`, { count: h.memberCount })}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState message={t('households.none')} />
        )
      ) : households.isError ? (
        <LoadError message={t('households.loadError')} onRetry={() => void households.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2].map((n: number) => (
            <SkeletonBlock key={n} className="h-16 w-full" />
          ))}
        </ContentSkeleton>
      )}
      <SettingsCard title={t('households.start')}>
        {create.isError ? <FormError message={householdError(t, create.error, 'households.errors.tooMany')} /> : null}
        <NameRow
          label={t('households.name')}
          submitLabel={t('households.create')}
          pending={create.isPending}
          onSubmit={(name: string, done: () => void): void =>
            create.mutate(name, { onSuccess: (h: Household): void => open(h, done) })
          }
        />
      </SettingsCard>
      <SettingsCard title={t('households.join.title')} description={t('households.join.byCode')}>
        {accept.isError ? (
          <FormError
            message={householdError(t, accept.error, 'households.errors.code', 'households.errors.alreadyMember')}
          />
        ) : null}
        <NameRow
          label={t('households.join.code')}
          submitLabel={t('households.join.submit')}
          maxLength={64}
          pending={accept.isPending}
          onSubmit={(code: string, done: () => void): void =>
            accept.mutate(code, { onSuccess: (h: Household): void => open(h, done) })
          }
        />
      </SettingsCard>
    </Page>
  );
}
