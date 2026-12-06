import { type ReactElement, useEffect, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';

/** A form's error, announced as an alert and focused when it appears. Renders nothing without a message. */
export function FormError({ message }: { readonly message?: string | undefined }): ReactElement | null {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <Alert ref={ref} variant="destructive" tabIndex={-1} className="focus-visible:ring-3 focus-visible:ring-ring">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
