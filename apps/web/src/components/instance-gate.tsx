import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { type PublicInstance, useInstance } from '@/hooks';
import { AuthCard } from './auth-card';
import { FormError } from './form-error';

/** Renders its children once the public instance has loaded; until then a loading line, or the error with a retry. */
export function InstanceGate({
  title,
  children,
}: {
  readonly title: string;
  readonly children: (instance: PublicInstance) => ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const { data, isError, refetch } = useInstance();
  if (data) return <>{children(data)}</>;
  return (
    <AuthCard title={title}>
      {isError ? (
        <>
          <FormError message={t('auth.errors.instance')} />
          <Button className="h-11 w-full" onClick={() => void refetch()}>
            {t('auth.errors.retry')}
          </Button>
        </>
      ) : (
        <p role="status">{t('auth.loading')}</p>
      )}
    </AuthCard>
  );
}
