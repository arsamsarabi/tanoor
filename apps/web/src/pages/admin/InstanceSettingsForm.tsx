import { INSTANCE_NAME_MAX, type Measurement, REGISTRATIONS, type Registration } from '@tanoor/core/instance';
import { type ChangeEvent, type FormEvent, type ReactElement, type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, SaveBar, TextField } from '@/components';
import { MeasurementField } from '@/components/measurement-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { InstanceSettings } from '@/hooks';
import { draftOf, nameBlank, type SettingsDraft, settingsPatch } from '@/services';

const isRegistration = (v: string): v is Registration => (REGISTRATIONS as readonly string[]).includes(v);

interface Props {
  readonly settings: InstanceSettings;
  readonly onSave: (patch: ReturnType<typeof settingsPatch>) => void;
  readonly saving: boolean;
  readonly saved: boolean;
  readonly error?: string | undefined;
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-4 border-t pt-6 first-of-type:border-t-0 first-of-type:pt-0">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  );
}

function SwitchRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange?: (v: boolean) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <Label htmlFor={id}>{label}</Label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

/** A controlled draft of the settings; "Save changes" sends only what differs from the saved values. */
export function InstanceSettingsForm({ settings, onSave, saving, saved, error }: Props): ReactElement {
  const { t } = useTranslation();
  const regId = useId();
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(settings));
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
    <form onSubmit={submit} className="flex flex-col gap-8">
      <FormError message={error} />
      <Section title={t('admin.sections.general')}>
        <TextField
          name="name"
          value={draft.name}
          maxLength={INSTANCE_NAME_MAX}
          required
          error={blank ? t('admin.nameRequired') : undefined}
          label={t('admin.name')}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => set('name', e.currentTarget.value)}
        />
      </Section>
      <Section title={t('admin.sections.registration')}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={regId}>{t('admin.registration.label')}</Label>
          <Select
            value={draft.registration}
            onValueChange={(v: string): void => {
              if (isRegistration(v)) set('registration', v);
            }}
          >
            <SelectTrigger id={regId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {REGISTRATIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`admin.registration.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {draft.registration === 'open' ? (
          <Alert>
            <AlertDescription>{t('admin.openWarning')}</AlertDescription>
          </Alert>
        ) : null}
      </Section>
      <Section title={t('admin.sections.measurement')}>
        <MeasurementField
          legend={t('admin.measurementLegend')}
          value={draft.defaultMeasurement}
          onChange={(v: Measurement | null): void => {
            if (v) set('defaultMeasurement', v);
          }}
        />
      </Section>
      <Section title={t('admin.sections.community')}>
        <SwitchRow
          label={t('admin.exploreSignedOut')}
          checked={draft.exploreSignedOut}
          onChange={(v: boolean): void => set('exploreSignedOut', v)}
        />
        <SwitchRow
          label={t('admin.reportButton')}
          checked={draft.reportButton}
          onChange={(v: boolean): void => set('reportButton', v)}
        />
        {/* Nothing reads the subscriptions flag in Phase 1, so it is shown but can't be changed. */}
        <SwitchRow label={t('admin.subscriptions')} checked={settings.features.subscriptions} disabled />
      </Section>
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
