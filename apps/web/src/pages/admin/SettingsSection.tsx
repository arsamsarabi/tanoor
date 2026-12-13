import type { Schemas } from '@tanoor/api-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { useInstanceSettings, useUpdateInstanceSettings } from '@/hooks';
import { InstanceSettingsForm } from './InstanceSettingsForm';

type InstanceSettingsPatch = Schemas['InstanceSettingsPatch'];

/** Shaped like the form: two cards of labelled controls, then Save. */
function SettingsSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {[1, 2].map((n: number) => (
        <div key={n} className="flex flex-col gap-4 rounded-xl border p-4 md:p-6">
          <SkeletonBlock className="h-7 w-40" />
          <SkeletonBlock className="h-11" />
        </div>
      ))}
      <SkeletonBlock className="h-11 w-36" />
    </ContentSkeleton>
  );
}

/** Load, edit and save one tab's instance settings. */
export function SettingsSection({ part }: { readonly part: 'general' | 'registration' }): ReactElement {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  const update = useUpdateInstanceSettings();
  if (settings.data) {
    return (
      <InstanceSettingsForm
        part={part}
        settings={settings.data}
        onSave={(patch: InstanceSettingsPatch): void => update.mutate(patch)}
        saving={update.isPending}
        saved={update.isSuccess}
        error={update.error ? t('admin.saveError') : undefined}
      />
    );
  }
  return settings.isError ? (
    <LoadError message={t('admin.loadError')} onRetry={() => void settings.refetch()} />
  ) : (
    <SettingsSkeleton />
  );
}
