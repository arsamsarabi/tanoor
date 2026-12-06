import {
  INSTANCE_NAME_MAX,
  REGISTRATIONS,
  type Registration,
  VISIBILITIES,
  type Visibility,
} from '@tanoor/core/instance';
import { type ChangeEvent, type FormEvent, type ReactElement, type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { InstanceSettings } from '@/hooks';
import { draftOf, nameBlank, type SettingsDraft, settingsPatch } from '@/services';

const isRegistration = (v: string): v is Registration => (REGISTRATIONS as readonly string[]).includes(v);
const isVisibility = (v: string): v is Visibility => (VISIBILITIES as readonly string[]).includes(v);

interface Props {
  readonly settings: InstanceSettings;
  readonly onSave: (patch: ReturnType<typeof settingsPatch>) => void;
  readonly saving: boolean;
  readonly saved: boolean;
  readonly error?: string | undefined;
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <Card>
      <CardHeader>
        <h2 className="font-heading text-lg font-semibold">{title}</h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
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
  const visId = useId();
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
    <form onSubmit={submit} className="flex flex-col gap-6">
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
            <SelectTrigger id={regId} className="h-11 w-full">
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
      <Section title={t('admin.sections.community')}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={visId}>{t('admin.defaultVisibility.label')}</Label>
          <Select
            value={draft.defaultVisibility}
            onValueChange={(v: string): void => {
              if (isVisibility(v)) set('defaultVisibility', v);
            }}
          >
            <SelectTrigger id={visId} className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {VISIBILITIES.map((v) => (
                <SelectItem key={v} value={v}>
                  {t(`admin.defaultVisibility.${v}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className="h-11 px-6" disabled={!dirty || blank || saving}>
          {saving ? t('admin.saving') : t('admin.save')}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {saved && !dirty ? t('admin.saved') : null}
        </p>
      </div>
    </form>
  );
}
