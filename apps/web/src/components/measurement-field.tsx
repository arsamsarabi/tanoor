import { MEASUREMENTS, type Measurement } from '@tanoor/core/instance';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { type Choice, ChoiceCards } from './choice-cards';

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
  hideLegend = false,
}: {
  /** Where a heading above already says it: the legend then only names the group. */
  readonly hideLegend?: boolean;
  readonly legend: string;
  readonly value: Measurement | null;
  readonly onChange: (v: Measurement | null) => void;
  readonly defaultLabel?: string;
}): ReactElement {
  const { t } = useTranslation();
  const options: readonly Choice[] = [
    ...(defaultLabel ? [{ value: DEFAULT, label: defaultLabel }] : []),
    ...MEASUREMENTS.map((m: Measurement) => ({ value: m, label: t(`measurement.${m}`) })),
  ];
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 font-medium'}>{legend}</legend>
      <ChoiceCards
        label={legend}
        value={value ?? DEFAULT}
        options={options}
        onChange={(v: string): void => {
          if (v === DEFAULT) onChange(null);
          else if (isMeasurement(v)) onChange(v);
        }}
      />
      <p className="text-small text-muted-foreground">{t('measurement.hint')}</p>
    </fieldset>
  );
}
