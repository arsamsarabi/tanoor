import { type ReactElement, type ReactNode, type Ref, useId } from 'react';

/** One group of related settings: a titled card. */
export function SettingsCard({
  title,
  description,
  headingRef,
  children,
}: {
  readonly title: string;
  readonly description?: string;
  /** For a panel that moves focus back to its heading. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly children: ReactNode;
}): ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-card md:p-6">
      <div className="flex flex-col gap-1">
        <h2
          id={id}
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className="rounded-sm font-heading text-section outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {title}
        </h2>
        {description ? <p className="text-small text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
