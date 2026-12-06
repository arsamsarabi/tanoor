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
  const step: 'account' | 'purpose' = data ? 'purpose' : 'account';
  // Undefined until the session has settled, so a reload mid-setup doesn't count as a step change.
  const settledStep = !data && (isPending || isError) ? undefined : step;
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<typeof settledStep>(undefined);
  // Move focus to the new step's title only when one real step follows another.
  useEffect(() => {
    if (settledStep && shown.current && shown.current !== settledStep) heading.current?.focus();
    if (settledStep) shown.current = settledStep;
  }, [settledStep]);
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
