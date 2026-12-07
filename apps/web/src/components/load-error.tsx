import { IconRefresh } from '@tabler/icons-react';
import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/**
 * A failed load: what happened (`message`, our own copy, never the server's text), what to do, and Try again.
 * Announced as an alert and focused when it appears. Calm `card` colours: the guide keeps `destructive` for deleting.
 */
export function LoadError({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  // No scroll: it replaces content at the top of the page, and the styleguide shows one mid-page.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <Alert ref={ref} tabIndex={-1} className="gap-1 rounded-xl p-4 focus-visible:ring-3 focus-visible:ring-ring">
      <AlertTitle>{message}</AlertTitle>
      <AlertDescription>{t('auth.errors.loadHint')}</AlertDescription>
      <div className="mt-3">
        <Button type="button" variant="outline" className="h-11 px-6" onClick={onRetry}>
          <IconRefresh aria-hidden />
          {t('auth.errors.retry')}
        </Button>
      </div>
    </Alert>
  );
}
