import { HOUSEHOLD_LIMITS } from '@tanoor/core/households';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';

/** One field and its button: a household's name, or an invite code. Clears after a success. */
export function NameRow({
  label,
  submitLabel,
  initial = '',
  maxLength = HOUSEHOLD_LIMITS.name,
  pending,
  onSubmit,
}: {
  readonly label: string;
  readonly submitLabel: string;
  readonly initial?: string;
  readonly maxLength?: number;
  readonly pending: boolean;
  /** Call `done` once it has worked. */
  readonly onSubmit: (value: string, done: () => void) => void;
}): ReactElement {
  const [value, setValue] = useState(initial);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (value.trim()) onSubmit(value.trim(), () => setValue(initial));
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div className="min-w-48 flex-1">
        <TextField
          label={label}
          value={value}
          required
          maxLength={maxLength}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setValue(e.target.value)}
        />
      </div>
      <Button type="submit" variant="outline" className="h-11 px-4" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
