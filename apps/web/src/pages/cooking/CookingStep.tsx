import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo } from '@/components';
import type { CookingStep as Step } from '@/services';
import { StepTimers } from './StepTimers';

/** The current step in large type, a chip per time it mentions, and its photo. */
export function CookingStep({ step, recipeName }: { readonly step: Step; readonly recipeName: string }): ReactElement {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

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
      <StepTimers step={step} />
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
