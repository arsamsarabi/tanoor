import { IconChevronDown, IconX } from '@tabler/icons-react';
import { type ChangeEvent, type ReactElement, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface Props<T extends string> {
  readonly legend: string;
  /** What the closed control says, such as "Choose allergens". */
  readonly placeholder: string;
  readonly options: readonly T[];
  readonly label: (option: T) => string;
  readonly value: readonly T[];
  readonly onChange: (value: T[]) => void;
}

/** Pick several from a list: a searchable dropdown of checkboxes, with what is chosen shown as removable chips. */
export function MultiSelect<T extends string>({
  legend,
  placeholder,
  options,
  label,
  value,
  onChange,
}: Props<T>): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const shown = options.filter((o: T) => label(o).toLowerCase().includes(query.trim().toLowerCase()));
  // Kept in the list's own order, however they were ticked.
  const toggle = (option: T, on: boolean): void =>
    onChange(options.filter((x: T) => (x === option ? on : value.includes(x))));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-medium">{legend}</legend>
      <Popover onOpenChange={(): void => setQuery('')}>
        <PopoverTrigger
          ref={trigger}
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-start text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <span>{placeholder}</span>
          <IconChevronDown aria-hidden className="size-4" />
        </PopoverTrigger>
        <PopoverContent aria-label={legend} className="flex flex-col gap-2">
          <Input
            type="search"
            aria-label={t('multiSelect.search')}
            placeholder={t('multiSelect.search')}
            className="h-11"
            value={query}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setQuery(e.currentTarget.value)}
          />
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {shown.map((o: T) => (
              <div key={o} className="flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-accent">
                <Checkbox
                  id={`${id}-${o}`}
                  checked={value.includes(o)}
                  onCheckedChange={(v: boolean | 'indeterminate'): void => toggle(o, v === true)}
                />
                <Label htmlFor={`${id}-${o}`} className="min-h-11 flex-1 items-center">
                  {label(o)}
                </Label>
              </div>
            ))}
            {shown.length ? null : <p className="px-2 py-3 text-small">{t('multiSelect.none')}</p>}
          </div>
        </PopoverContent>
      </Popover>
      {value.length ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((o: T) => (
            <li key={o}>
              <button
                type="button"
                aria-label={t('multiSelect.remove', { name: label(o) })}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-secondary px-4 text-secondary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
                onClick={(): void => {
                  toggle(o, false);
                  // The chip leaves with the focus on it: put that on the control that brings it back.
                  trigger.current?.focus();
                }}
              >
                {label(o)}
                <IconX aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}
