import { type ReactElement, useId } from 'react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

export interface Choice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
}

/** One of a few, each a card that is wholly clickable, with a line saying what it means. */
export function ChoiceCards({
  label,
  value,
  options,
  onChange,
}: {
  /** The group's accessible name. */
  readonly label: string;
  readonly value: string;
  readonly options: readonly Choice[];
  readonly onChange: (value: string) => void;
}): ReactElement {
  const id = useId();
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={onChange} className="gap-2">
      {options.map((o: Choice) => (
        <div
          key={o.value}
          className="relative flex items-start gap-3 rounded-lg border border-input p-3 has-data-checked:border-ring has-data-checked:bg-accent has-data-checked:text-accent-foreground"
        >
          <RadioGroupItem
            id={`${id}-${o.value}`}
            value={o.value}
            aria-describedby={o.description ? `${id}-${o.value}-about` : undefined}
            className="relative z-10 mt-1"
          />
          <div className="flex flex-col gap-1">
            {/* Stretched over the card, so all of it is the tap target. */}
            <Label htmlFor={`${id}-${o.value}`} className="min-h-6 text-base after:absolute after:inset-0">
              {o.label}
            </Label>
            {o.description ? (
              <p id={`${id}-${o.value}-about`} className="text-small">
                {o.description}
              </p>
            ) : null}
          </div>
        </div>
      ))}
    </RadioGroup>
  );
}
