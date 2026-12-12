import { IconClock } from '@tabler/icons-react';
import { findStepDurations } from '@tanoor/core/recipes';
import { type ReactElement, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo } from '@/components';
import { Button } from '@/components/ui/button';
import type { CookingStep as Step } from '@/services';
import { useCookingSession } from './CookingSession';

/** The current step in large type, a chip per time it mentions, and its photo. */
export function CookingStep({ step, recipeName }: { readonly step: Step; readonly recipeName: string }): ReactElement {
  const { t } = useTranslation();
  const { startTimer } = useCookingSession();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const durations = useMemo(() => findStepDurations(step.text), [step.text]);

  // A new step moves focus to its heading, so a screen reader reads it; the first render leaves focus alone.
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus({ preventScroll: true });
  }, [step.id]);

  return (
    <section className="flex min-h-64 flex-col gap-5">
      <div className="flex flex-col gap-1">
        {step.section ? <p className="text-group text-muted-foreground uppercase">{step.section}</p> : null}
        <h2
          ref={heading}
          tabIndex={-1}
          className="font-heading text-section outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {t('cooking.step', { n: step.number })}
        </h2>
      </div>
      <p className="max-w-[60ch] text-cook whitespace-pre-line md:text-cook-lg">{step.text}</p>
      {durations.length ? (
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
      ) : null}
      {step.image ? (
        <Photo
          id={step.image}
          alt={t('cooking.stepPhoto', { n: step.number, name: recipeName })}
          sizes="(min-width: 1024px) 40rem, 100vw"
          className="aspect-[4/3] w-full max-w-xl rounded-xl object-cover"
        />
      ) : null}
    </section>
  );
}
