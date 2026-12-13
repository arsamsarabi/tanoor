import { INSTANCE_NAME_MAX, PURPOSES, type Purpose } from '@tanoor/core/instance';
import { useNavigate } from '@tanstack/react-router';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AlreadyOnboardedError, useOnboard } from '@/hooks';
import { cn } from '@/lib';

const isPurpose = (v: string): v is Purpose => (PURPOSES as readonly string[]).includes(v);

/** Step 2: name the instance and pick the preset that sets registration, Explore and reporting. */
export function PurposeStep({
  defaultName,
  onDone,
}: {
  readonly defaultName: string;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const onboard = useOnboard();
  const [purpose, setPurpose] = useState<Purpose | undefined>();

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (!purpose) return;
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    onboard.mutate(
      { name: name || defaultName, purpose },
      {
        onSuccess: onDone,
        // Set up already (another tab, or a double submit): the instance was refreshed, so just go to the library.
        onError: (err: Error) => (err instanceof AlreadyOnboardedError ? void navigate({ to: '/recipes' }) : undefined),
      },
    );
  };

  const error = onboard.error instanceof AlreadyOnboardedError ? undefined : onboard.error?.message;
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormError message={error ? error : undefined} />
      <TextField
        name="name"
        defaultValue={defaultName}
        maxLength={INSTANCE_NAME_MAX}
        required
        label={t('setup.instanceName')}
      />
      <RadioGroup
        aria-labelledby="setup-step-title"
        value={purpose ?? ''}
        onValueChange={(v: string): void => {
          if (isPurpose(v)) setPurpose(v);
        }}
      >
        {PURPOSES.map((p) => (
          <div
            key={p}
            className={cn(
              'relative flex min-h-11 items-start gap-3 rounded-lg border-2 bg-card p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring',
              purpose === p ? 'border-ring' : 'border-input',
            )}
          >
            <RadioGroupItem
              id={`purpose-${p}`}
              value={p}
              aria-describedby={`purpose-${p}-body`}
              className="relative z-10 mt-1"
            />
            <div className="flex flex-col gap-1">
              {/* The label stretches over the whole card, so the card is one big tap target. */}
              <Label htmlFor={`purpose-${p}`} className="font-heading text-base after:absolute after:inset-0">
                {t(`setup.purpose.${p}.title`)}
              </Label>
              <p id={`purpose-${p}-body`} className="text-small text-muted-foreground">
                {t(`setup.purpose.${p}.body`)}
              </p>
            </div>
          </div>
        ))}
      </RadioGroup>
      <p className="text-small text-muted-foreground">{t('setup.presetNote')}</p>
      <Button type="submit" className="h-11 w-full" disabled={!purpose || onboard.isPending}>
        {onboard.isPending ? t('setup.pending') : t('setup.finish')}
      </Button>
    </form>
  );
}
