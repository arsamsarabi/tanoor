import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentStates } from './ComponentStates';
import { StatesKit } from './StatesKit';

// The colour tokens from docs/design/guide.md, plus the pairs and borders components rely on.
const COLOUR_TOKENS = [
  'background',
  'card',
  'foreground',
  'muted-foreground',
  'primary',
  'primary-hover',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'accent',
  'accent-foreground',
  'muted',
  'destructive',
  'border',
  'input',
  'ring',
] as const;

// Demo copy is literal: it is sample content, not app chrome.
const TYPE_SCALE = [
  {
    role: 'Display · Newsreader 40/44, 56/60 from md',
    className: 'font-heading text-display md:text-display-md',
    sample: 'Red lentil dal',
  },
  { role: 'Page title · Newsreader 32/38', className: 'font-heading text-title', sample: 'Your recipes' },
  { role: 'Section · Newsreader 22/28', className: 'font-heading text-section', sample: 'Ingredients' },
  { role: 'Group · Inter 15/22', className: 'text-group', sample: 'The tarka' },
  { role: 'Body · Inter 16/26', className: 'text-body', sample: 'A weeknight dal, ready in forty minutes.' },
  { role: 'Step · Inter 18/30', className: 'text-step', sample: 'Rinse the lentils until the water runs clear.' },
  { role: 'Small · Inter 13/18', className: 'text-small text-muted-foreground', sample: 'Serves 4 · 40 min' },
  { role: 'Label caps · Inter 11/14', className: 'text-label uppercase', sample: 'Prep' },
] as const;

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  );
}

/** Every design token and `components/ui` component in the current palette. Unlinked, static, noindex. */
export function StyleguidePage(): ReactElement {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-12 px-4 pb-12 pt-8 md:px-8">
      <title>{t('styleguide.title')}</title>
      <meta name="robots" content="noindex" />
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-title">{t('styleguide.title')}</h1>
        <p className="text-muted-foreground">{t('styleguide.intro')}</p>
      </header>

      <Section title={t('styleguide.colour')}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {COLOUR_TOKENS.map((token) => (
            <li key={token} className="flex flex-col gap-2">
              {/* Inline style: one swatch per token name, which static utilities can't enumerate. */}
              <div aria-hidden className="h-16 rounded-lg border" style={{ background: `var(--${token})` }} />
              <code className="text-small">{token}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('styleguide.type')}>
        <dl className="flex flex-col gap-6">
          {TYPE_SCALE.map(({ role, className, sample }) => (
            <div key={role} className="flex flex-col gap-1">
              <dt className="text-small text-muted-foreground">{role}</dt>
              <dd className={className}>{sample}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title={t('styleguide.shape')}>
        <div className="flex flex-wrap gap-6">
          <div className="flex size-32 items-end rounded-xl border bg-card p-3 text-small">rounded-xl · card</div>
          <div className="flex size-32 items-end rounded-lg border bg-card p-3 text-small">rounded-lg · control</div>
          <div className="flex size-32 items-end rounded-xl bg-card p-3 text-small shadow-float">shadow-float</div>
        </div>
      </Section>

      <Section title={t('styleguide.components')}>
        <ComponentStates />
      </Section>

      <Section title={t('styleguide.states')}>
        <StatesKit />
      </Section>
    </main>
  );
}
