import { INSTANCE_NAME_MAX, type Measurement, REGISTRATIONS, type Registration } from '@tanoor/core/instance';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, SaveBar, TextField } from '@/components';
import { ChoiceCards } from '@/components/choice-cards';
import { LeaveGuard } from '@/components/leave-guard';
import { MeasurementField } from '@/components/measurement-field';
import { SettingsCard } from '@/components/settings-card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { InstanceSettings } from '@/hooks';
import { draftOf, nameBlank, type SettingsDraft, settingsPatch } from '@/services';

const isRegistration = (v: string): v is Registration => (REGISTRATIONS as readonly string[]).includes(v);

interface Props {
  /** Which tab's settings to show. Only what changed is sent, so each tab saves just its own. */
  readonly part: 'general' | 'registration';
  readonly settings: InstanceSettings;
  readonly onSave: (patch: ReturnType<typeof settingsPatch>) => void;
  readonly saving: boolean;
  readonly saved: boolean;
  readonly error?: string | undefined;
}

function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly onChange: (v: boolean) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-about`} className="text-small text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch id={id} aria-describedby={`${id}-about`} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A controlled draft of the settings; "Save changes" sends only what differs from the saved values. */
export function InstanceSettingsForm({ part, settings, onSave, saving, saved, error }: Props): ReactElement {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(settings));
  // Lock sign-ups changes the registration from outside the form: the draft follows it.
  const [registration, setRegistration] = useState(settings.registration);
  if (registration !== settings.registration) {
    setRegistration(settings.registration);
    setDraft((d: SettingsDraft): SettingsDraft => ({ ...d, registration: settings.registration }));
  }
  const patch = settingsPatch(settings, draft);
  const dirty = Object.keys(patch).length > 0;
  const blank = nameBlank(draft);
  const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]): void =>
    setDraft((d: SettingsDraft): SettingsDraft => ({ ...d, [key]: value }));
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (dirty && !blank) onSave(patch);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <LeaveGuard dirty={dirty && !saving} body={t('admin.discardBody')} />
      <FormError message={error} />
      {part === 'general' ? (
        <>
          <SettingsCard title={t('admin.sections.general')}>
            <TextField
              name="name"
              value={draft.name}
              maxLength={INSTANCE_NAME_MAX}
              required
              error={blank ? t('admin.nameRequired') : undefined}
              label={t('admin.name')}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => set('name', e.currentTarget.value)}
            />
          </SettingsCard>
          <SettingsCard title={t('admin.sections.community')}>
            <SwitchRow
              label={t('admin.exploreSignedOut')}
              description={t('admin.exploreSignedOutAbout')}
              checked={draft.exploreSignedOut}
              onChange={(v: boolean): void => set('exploreSignedOut', v)}
            />
            <SwitchRow
              label={t('admin.reportButton')}
              description={t('admin.reportButtonAbout')}
              checked={draft.reportButton}
              onChange={(v: boolean): void => set('reportButton', v)}
            />
            <SwitchRow
              label={t('admin.social')}
              description={t('admin.socialAbout')}
              checked={draft.social}
              onChange={(v: boolean): void => set('social', v)}
            />
          </SettingsCard>
          <SettingsCard title={t('admin.sections.measurement')}>
            <MeasurementField
              legend={t('admin.measurementLegend')}
              value={draft.defaultMeasurement}
              onChange={(v: Measurement | null): void => {
                if (v) set('defaultMeasurement', v);
              }}
            />
          </SettingsCard>
        </>
      ) : (
        <SettingsCard title={t('admin.sections.registration')} description={t('admin.registration.label')}>
          <ChoiceCards
            label={t('admin.registration.label')}
            value={draft.registration}
            options={REGISTRATIONS.map((r: Registration) => ({
              value: r,
              label: t(`admin.registration.${r}`),
              description: t(`admin.registration.about.${r}`),
            }))}
            onChange={(v: string): void => {
              if (isRegistration(v)) set('registration', v);
            }}
          />
          {draft.registration === 'open' ? (
            <Alert>
              <AlertDescription>{t('admin.openWarning')}</AlertDescription>
            </Alert>
          ) : null}
        </SettingsCard>
      )}
      <SaveBar
        dirty={dirty}
        pending={saving}
        blockedReason={blank ? t('admin.nameBlocksSave') : undefined}
        savedMessage={saved ? t('admin.saved') : null}
        label={t('admin.save')}
        pendingLabel={t('admin.saving')}
      />
    </form>
  );
}
