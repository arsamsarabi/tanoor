import { type ComponentProps, type ReactElement, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  readonly label: string;
  /** Help text, tied to the input with aria-describedby. */
  readonly hint?: string;
  /** Marks the input invalid for assistive tech, after a failed submit. */
  readonly invalid?: boolean;
  /** An inline error for this field; implies `invalid`. */
  readonly error?: string | undefined;
}

/** A labelled input with optional hint text; 44px tall so it is easy to tap. */
export function TextField({ label, hint, invalid, error, className, ...props }: TextFieldProps): ReactElement {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        className={cn('h-11', className)}
        aria-describedby={describedBy}
        aria-invalid={invalid || Boolean(error) || undefined}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
