import { type ComponentProps, type ReactElement, useId } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface TextAreaFieldProps extends Omit<ComponentProps<'textarea'>, 'id'> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string | undefined;
}

/** TextField's multi-line twin: label, hint and inline error tied to the textarea. */
export function TextAreaField({ label, hint, error, ...props }: TextAreaFieldProps): ReactElement {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} aria-describedby={describedBy} aria-invalid={Boolean(error) || undefined} {...props} />
      {hint ? (
        <p id={`${id}-hint`} className="text-small text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-small text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** An error about a whole list. Focusable, so a failed save can move focus to it. */
export function ListError({ message }: { readonly message?: string | undefined }): ReactElement | null {
  if (!message) return null;
  return (
    <p
      data-invalid
      tabIndex={-1}
      className="rounded-lg text-small text-destructive outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      {message}
    </p>
  );
}
