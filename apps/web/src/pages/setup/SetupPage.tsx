import { type ReactElement, useEffect, useRef } from 'react';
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
  // Read the fields the render uses up here: TanStack Query only re-renders for fields it saw read.
  const { data, isError, isPending } = session;
  const step = data ? 'purpose' : 'account';
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // Move focus to the new step's title when the step changes, not on first mount.
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);
  return (
    <InstanceGate title={title}>
      {(instance: PublicInstance): ReactElement => {
        if (!data && !isError && isPending) {
          return (
            <AuthCard title={title} className="max-w-lg">
              <p role="status">{t('auth.loading')}</p>
            </AuthCard>
          );
        }
        if (isError) {
          return (
            <AuthCard title={title} className="max-w-lg">
              <FormError message={t('auth.errors.instance')} />
              <Button className="h-11 w-full" onClick={() => void session.refetch()}>
                {t('auth.errors.retry')}
              </Button>
            </AuthCard>
          );
        }
        return (
          <AuthCard title={title} className="max-w-lg">
            <ol
              aria-label={t('setup.stepsLabel')}
              className="flex list-inside list-decimal flex-col gap-1 text-sm sm:flex-row sm:gap-6"
            >
              {(['account', 'purpose'] as const).map((s) => (
                <li
                  key={s}
                  aria-current={s === step ? 'step' : undefined}
                  className={cn(s === step ? 'font-semibold text-foreground' : 'text-muted-foreground')}
                >
                  {t(`setup.steps.${s}`)}
                </li>
              ))}
            </ol>
            <h2
              ref={heading}
              id="setup-step-title"
              tabIndex={-1}
              className="font-heading text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              {t(`setup.steps.${step}`)}
            </h2>
            {step === 'account' ? <AdminAccountStep /> : <PurposeStep defaultName={instance.name} />}
          </AuthCard>
        );
      }}
    </InstanceGate>
  );
}
