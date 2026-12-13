import { RadioGroup } from 'radix-ui';
import { type ReactElement, useId } from 'react';

/** Pick one of a few, all on show as pills; arrow keys move between them. */
export function PillChoice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  readonly legend: string;
  readonly value: T;
  readonly options: readonly (readonly [value: T, label: string])[];
  readonly onChange: (value: T) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm font-medium">
        {legend}
      </span>
      <RadioGroup.Root
        aria-labelledby={id}
        value={value}
        onValueChange={(v: string): void => onChange(v as T)}
        className="flex flex-wrap gap-2"
      >
        {options.map(([option, label]: readonly [T, string]) => (
          <RadioGroup.Item
            key={option}
            value={option}
            className="min-h-11 rounded-full border border-input bg-card px-4 outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:font-semibold data-[state=checked]:text-primary-foreground"
          >
            {label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
