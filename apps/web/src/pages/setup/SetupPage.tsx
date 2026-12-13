import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthCard, AuthCardFallback, InstanceGate } from '@/components';
import { type PublicInstance, useSession } from '@/hooks';
import { cn } from '@/lib';
import { AdminAccountStep } from './AdminAccountStep';
import { PurposeStep } from './PurposeStep';
import { ReadyStep } from './ReadyStep';

/**
 * The admin account, the purpose, then an optional "get ready" step. A signed-in admin who reloads before
 * choosing a purpose resumes at step 2; after it, the root guard sends /setup to the library.
 */
export function SetupPage(): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const title = t('setup.title');
  // Read the fields the render uses up here: TanStack Query only re-renders for fields it saw read.
  const { data, isError, isPending } = session;
  const [onboarded, setOnboarded] = useState(false);
  const step: 'account' | 'purpose' | 'ready' = onboarded ? 'ready' : data ? 'purpose' : 'account';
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
        if (isError || (!data && isPending)) {
          return (
            <AuthCardFallback
              title={title}
              className="max-w-lg"
              error={isError}
              onRetry={() => void session.refetch()}
            />
          );
        }
        return (
          <AuthCard title={title} className="max-w-lg">
            <ol
              aria-label={t('setup.stepsLabel')}
              className="flex list-inside list-decimal flex-col gap-1 text-small sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6"
            >
              {(['account', 'purpose', 'ready'] as const).map((s) => (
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
              className="font-heading text-section outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              {t(`setup.steps.${step}`)}
            </h2>
            {step === 'account' ? <AdminAccountStep /> : null}
            {step === 'purpose' ? (
              <PurposeStep defaultName={instance.name} onDone={(): void => setOnboarded(true)} />
            ) : null}
            {step === 'ready' ? <ReadyStep instance={instance} /> : null}
          </AuthCard>
        );
      }}
    </InstanceGate>
  );
}
