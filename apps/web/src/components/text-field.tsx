import { type ComponentProps, type ReactElement, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  readonly label: string;
  /** Help text, tied to the input with aria-describedby. */
  readonly hint?: string;
  /** Marks the input invalid for assistive tech, after a failed submit. */
  readonly invalid?: boolean;
  /** Keeps the label for screen readers only, for dense rows whose placeholder says the same. */
  readonly labelHidden?: boolean;
  /** An inline error for this field; implies `invalid`. */
  readonly error?: string | undefined;
}

/** A labelled input with optional hint text. */
export function TextField({
  label,
  hint,
  invalid,
  labelHidden,
  error,
  className,
  ...props
}: TextFieldProps): ReactElement {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={labelHidden ? 'flex flex-col gap-1' : 'flex flex-col gap-2'}>
      <Label htmlFor={id} className={labelHidden ? 'sr-only' : undefined}>
        {label}
      </Label>
      <Input
        id={id}
        className={className}
        aria-describedby={describedBy}
        aria-invalid={invalid || Boolean(error) || undefined}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-small text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-small text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
