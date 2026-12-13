import { IconArrowLeft, IconTrash } from '@tabler/icons-react';
import { canDeleteHousehold, canManage } from '@tanoor/core/households';
import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { EmptyState, FormError, LoadError, Page } from '@/components';
import { AvatarField } from '@/components/avatar-field';
import { HouseholdAvatar } from '@/components/household-avatar';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type HouseholdDetail, useDeleteHousehold, useHousehold, useUpdateHousehold } from '@/hooks';
import { ConfirmAction } from './ConfirmAction';
import { householdError } from './household-error';
import { InvitesCard } from './InvitesCard';
import { MembersCard } from './MembersCard';
import { NameRow } from './NameRow';
import { SharedCard } from './SharedCard';

function Settings({ household }: { readonly household: HouseholdDetail }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const rename = useUpdateHousehold(household.id);
  const picture = useUpdateHousehold(household.id);
  const remove = useDeleteHousehold(household.id);
  const failed = rename.error ?? remove.error;
  return (
    <SettingsCard title={t('households.settings')}>
      {failed ? <FormError message={householdError(t, failed)} /> : null}
      <AvatarField
        image={household.image}
        avatar={(preview: string | null) => (
          <HouseholdAvatar
            name={household.name}
            image={household.image}
            preview={preview}
            className="size-24 text-2xl"
          />
        )}
        saving={picture.isPending}
        saveError={picture.error ? householdError(t, picture.error) : undefined}
        onChange={(image: string | null): void => picture.mutate({ image })}
      />
      <NameRow
        key={household.name}
        label={t('households.name')}
        submitLabel={t('households.rename')}
        initial={household.name}
        pending={rename.isPending}
        onSubmit={(name: string): void => rename.mutate({ name })}
      />
      {canDeleteHousehold(household.roleName) ? (
        <div>
          <ConfirmAction
            label={t('households.delete')}
            title={t('households.deleteTitle', { name: household.name })}
            body={t('households.deleteBody')}
            icon={<IconTrash aria-hidden />}
            onConfirm={() => remove.mutate(undefined, { onSuccess: (): void => void navigate({ to: '/households' }) })}
          />
        </div>
      ) : null}
    </SettingsCard>
  );
}

/** One household: what is shared with it, its people, invites and settings. */
export function HouseholdPage({ householdId }: { readonly householdId: string }): ReactElement {
  const { t } = useTranslation();
  const household = useHousehold(householdId);
  const notFound = household.error instanceof ApiError && household.error.status === 404;
  const data = household.data;
  const back = (
    <Link
      to="/households"
      className="inline-flex min-h-11 items-center gap-1 rounded-sm text-small underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
    >
      <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
      {t('households.back')}
    </Link>
  );
  const before = (
    <div className="flex flex-col items-start gap-3">
      {back}
      {data?.image ? <HouseholdAvatar name={data.name} image={data.image} className="size-20 text-2xl" /> : null}
    </div>
  );
  return (
    <Page title={data?.name ?? t('households.one')} before={before}>
      {notFound ? (
        <EmptyState message={t('households.notFound')} />
      ) : data ? (
        <>
          <SharedCard householdId={householdId} />
          <MembersCard household={data} />
          {canManage(data.roleName) ? (
            <>
              <InvitesCard household={data} />
              <Settings household={data} />
            </>
          ) : null}
        </>
      ) : household.isError ? (
        <LoadError message={t('households.loadError')} onRetry={() => void household.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2].map((n: number) => (
            <SkeletonBlock key={n} className="h-32 w-full" />
          ))}
        </ContentSkeleton>
      )}
    </Page>
  );
}
