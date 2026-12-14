import { type ComponentProps, type ReactElement, type ReactNode, useId } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface TextAreaFieldProps extends Omit<ComponentProps<'textarea'>, 'id'> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string | undefined;
  readonly labelHidden?: boolean;
}

/** TextField's multi-line twin: label, hint and inline error tied to the textarea. */
export function TextAreaField({ label, hint, error, labelHidden, ...props }: TextAreaFieldProps): ReactElement {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className={labelHidden ? 'sr-only' : undefined}>
        {label}
      </Label>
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

/** A headed part of a tab, ruled off from the one above. */
export function Group({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  );
}
