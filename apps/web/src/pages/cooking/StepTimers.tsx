import { IconClock } from '@tabler/icons-react';
import { findStepDurations } from '@tanoor/core/recipes';
import { type ReactElement, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { CookingStep as Step } from '@/services';
import { useCookingSession } from './CookingSession';

/** A button per time the step's text mentions; each starts a timer. Nothing when it names none. */
export function StepTimers({ step }: { readonly step: Step }): ReactElement | null {
  const { t } = useTranslation();
  const { startTimer } = useCookingSession();
  const durations = useMemo(() => findStepDurations(step.text), [step.text]);
  if (!durations.length) return null;
  return (
    <ul aria-label={t('cooking.timers.suggested')} className="flex flex-wrap gap-2">
      {durations.map((d, i) => (
        // The same time can be named twice in a step; order is the identity.
        <li key={`${d.text}-${i}`}>
          <Button
            type="button"
            variant="outline"
            className="h-12 gap-2 px-4 text-body"
            onClick={() => startTimer(`${t('cooking.step', { n: step.number })}: ${d.text}`, d.seconds)}
          >
            <IconClock aria-hidden />
            {t('cooking.timers.start', { time: d.text })}
          </Button>
        </li>
      ))}
    </ul>
  );
}
