import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, FormError, InstanceGate } from '@/components';
import { Button } from '@/components/ui/button';
import { type PublicInstance, useSession } from '@/hooks';
import { cn } from '@/lib';
import { AdminAccountStep } from './AdminAccountStep';
import { PurposeStep } from './PurposeStep';

/** Two steps: the admin account, then the purpose. A signed-in visitor (the admin who reloaded) resumes at step 2. */
export function SetupPage(): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const title = t('setup.title');
  return (
    <InstanceGate title={title}>
      {(instance: PublicInstance): ReactElement => {
        if (!session.data && !session.isError && session.isPending) {
          return (
            <AuthCard title={title} className="max-w-lg">
              <p role="status">{t('auth.loading')}</p>
            </AuthCard>
          );
        }
        if (session.isError) {
          return (
            <AuthCard title={title} className="max-w-lg">
              <FormError message={t('auth.errors.instance')} />
              <Button className="h-11 w-full" onClick={() => void session.refetch()}>
                {t('auth.errors.retry')}
              </Button>
            </AuthCard>
          );
        }
        const step = session.data ? 'purpose' : 'account';
        return (
          <AuthCard title={title} className="max-w-lg">
            <ol aria-label={t('setup.stepsLabel')} className="flex flex-col gap-1 text-sm sm:flex-row sm:gap-6">
              {(['account', 'purpose'] as const).map((s, i) => (
                <li
                  key={s}
                  aria-current={s === step ? 'step' : undefined}
                  className={cn(s === step ? 'font-semibold text-foreground' : 'text-muted-foreground')}
                >
                  {i + 1}. {t(`setup.steps.${s}`)}
                </li>
              ))}
            </ol>
            {step === 'account' ? <AdminAccountStep /> : <PurposeStep defaultName={instance.name} />}
          </AuthCard>
        );
      }}
    </InstanceGate>
  );
}
