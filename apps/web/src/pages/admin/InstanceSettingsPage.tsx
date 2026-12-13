import type { Schemas } from '@tanoor/api-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Page, SectionTabs } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { useInstanceSettings, useUpdateInstanceSettings } from '@/hooks';
import { BackupPanel } from './BackupPanel';
import { InstanceSettingsForm } from './InstanceSettingsForm';
import { InvitesPanel } from './InvitesPanel';
import { UsagePanel } from './UsagePanel';

type InstanceSettingsPatch = Schemas['InstanceSettingsPatch'];

/** Shaped like the form: three sections of labelled controls, then Save. */
function SettingsSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {[1, 2, 3].map((n: number) => (
        <div key={n} className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0">
          <SkeletonBlock className="h-7 w-40" />
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="h-11" />
        </div>
      ))}
      <SkeletonBlock className="h-11 w-36" />
    </ContentSkeleton>
  );
}

/** Admin-only page (the route's guard sends everyone else home): load, edit and save the instance settings. */
export function InstanceSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  const registration = settings.data?.registration;
  const update = useUpdateInstanceSettings();
  return (
    <Page title={t('nav.admin')} tabs={<SectionTabs section="admin" />}>
      {settings.data ? (
        <InstanceSettingsForm
          settings={settings.data}
          onSave={(patch: InstanceSettingsPatch): void => update.mutate(patch)}
          saving={update.isPending}
          saved={update.isSuccess}
          error={update.error ? t('admin.saveError') : undefined}
        />
      ) : settings.isError ? (
        <LoadError message={t('admin.loadError')} onRetry={() => void settings.refetch()} />
      ) : (
        <SettingsSkeleton />
      )}
      {registration === 'invite_only' ? <InvitesPanel /> : null}
      <BackupPanel />
      {settings.data ? <UsagePanel /> : null}
    </Page>
  );
}
