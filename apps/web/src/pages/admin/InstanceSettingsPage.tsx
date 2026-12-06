import type { Schemas } from '@tanoor/api-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { useInstanceSettings, useUpdateInstanceSettings } from '@/hooks';
import { InstanceSettingsForm } from './InstanceSettingsForm';
import { InvitesPanel } from './InvitesPanel';

type InstanceSettingsPatch = Schemas['InstanceSettingsPatch'];

/** Admin-only page (the route's guard sends everyone else home): load, edit and save the instance settings. */
export function InstanceSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const settings = useInstanceSettings();
  const registration = settings.data?.registration;
  const update = useUpdateInstanceSettings();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-12 pt-8">
      <h1 className="mb-6 font-heading text-2xl font-semibold tracking-tight">{t('admin.title')}</h1>
      {settings.data ? (
        <InstanceSettingsForm
          settings={settings.data}
          onSave={(patch: InstanceSettingsPatch): void => update.mutate(patch)}
          saving={update.isPending}
          saved={update.isSuccess}
          error={update.error ? t('admin.saveError') : undefined}
        />
      ) : settings.isError ? (
        <div className="flex flex-col gap-4">
          <FormError message={t('admin.loadError')} />
          <Button className="h-11" onClick={() => void settings.refetch()}>
            {t('auth.errors.retry')}
          </Button>
        </div>
      ) : (
        <p role="status">{t('auth.loading')}</p>
      )}
      {registration === 'invite_only' ? (
        <div className="mt-6">
          <InvitesPanel />
        </div>
      ) : null}
    </main>
  );
}
