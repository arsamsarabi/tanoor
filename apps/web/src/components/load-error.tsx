import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormError } from './form-error';

/** A failed load: the alert and a Try again button. */
export function LoadError({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <FormError message={message} />
      <div>
        <Button type="button" className="h-11 px-6" onClick={onRetry}>
          {t('auth.errors.retry')}
        </Button>
      </div>
    </div>
  );
}
