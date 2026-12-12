import { MEASUREMENTS, type Measurement } from '@tanoor/core/instance';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

const DEFAULT = 'default';
const isMeasurement = (v: string): v is Measurement => (MEASUREMENTS as readonly string[]).includes(v);

/**
 * How amounts are shown. With `defaultLabel` there is a first option for "follow the instance" (value null),
 * which a cook's own setting needs and the instance's own default does not.
 */
export function MeasurementField({
  legend,
  value,
  onChange,
  defaultLabel,
}: {
  readonly legend: string;
  readonly value: Measurement | null;
  readonly onChange: (v: Measurement | null) => void;
  readonly defaultLabel?: string;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const options: readonly (readonly [string, string])[] = [
    ...(defaultLabel ? ([[DEFAULT, defaultLabel]] as const) : []),
    ...MEASUREMENTS.map((m: Measurement) => [m, t(`measurement.${m}`)] as const),
  ];
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-medium">{legend}</legend>
      <RadioGroup
        aria-label={legend}
        value={value ?? DEFAULT}
        onValueChange={(v: string): void => {
          if (v === DEFAULT) onChange(null);
          else if (isMeasurement(v)) onChange(v);
        }}
        className="gap-1"
      >
        {options.map(([v, label]: readonly [string, string]) => (
          <div key={v} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem id={`${id}-${v}`} value={v} />
            <Label htmlFor={`${id}-${v}`} className="min-h-11 flex-1 items-center text-base">
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
      <p className="text-small text-muted-foreground">{t('measurement.hint')}</p>
    </fieldset>
  );
}
