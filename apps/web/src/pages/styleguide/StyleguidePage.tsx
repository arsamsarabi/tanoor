import { type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GRID, RecipeCard } from '@/components';
import { AnimatedListItem } from '@/components/smoothui/animated-list';
import { Button } from '@/components/ui/button';
import type { RecipeSummary } from '@/hooks';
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
  { role: 'Section · Newsreader 26/32', className: 'font-heading text-section', sample: 'Ingredients' },
  { role: 'Card title · Newsreader 19/24', className: 'font-heading text-card-title', sample: 'Red lentil dal' },
  { role: 'Group · Atkinson 15/22', className: 'text-group', sample: 'The tarka' },
  { role: 'Body · Atkinson 16/26', className: 'text-body', sample: 'A weeknight dal, ready in forty minutes.' },
  { role: 'Step · Atkinson 18/30', className: 'text-step', sample: 'Rinse the lentils until the water runs clear.' },
  { role: 'Small · Atkinson 13/18', className: 'text-small text-muted-foreground', sample: 'Serves 4 · 40 min' },
  { role: 'Label caps · Atkinson 12/16', className: 'text-label uppercase', sample: 'Prep' },
] as const;

const sample = (id: string, over: Partial<RecipeSummary>): RecipeSummary => ({
  id,
  name: 'Red lentil dal',
  image: null,
  visibility: 'private',
  totalTime: null,
  suitableForDiet: [],
  allergens: [],
  author: { name: 'Ada Lovelace' },
  isFavourite: false,
  dateModified: '2026-12-06T10:00:00.000Z',
  ...over,
});

// Sample cards: full metadata, a long title, and one with neither time nor diet.
const SAMPLE_RECIPES = [
  sample('00000000-0000-4000-8000-000000000001', { totalTime: 'PT40M', suitableForDiet: ['VeganDiet'] }),
  sample('00000000-0000-4000-8000-000000000002', {
    name: "Grandma's slow-roasted lamb shoulder with saffron rice, barberries and a very generous herb salad",
    visibility: 'public',
    totalTime: 'PT4H15M',
    suitableForDiet: ['HalalDiet', 'GlutenFreeDiet'],
  }),
  sample('00000000-0000-4000-8000-000000000003', { name: 'pilau', visibility: 'unlisted' }),
];

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  );
}

const SAMPLE_STEPS = [
  'Rinse the lentils.',
  'Simmer with the turmeric for 20 minutes.',
  'Fry the cumin and garlic in ghee.',
  'Pour the tarka over the dal.',
] as const;

/** Steps staggering in, as on the recipe page; Replay remounts the list. */
function AnimatedListDemo(): ReactElement {
  const [run, setRun] = useState(0);
  return (
    <div className="flex flex-col items-start gap-4">
      <ol key={run} className="flex list-decimal flex-col gap-3 ps-8 text-step marker:text-muted-foreground">
        {SAMPLE_STEPS.map((step: string, i: number) => (
          <AnimatedListItem key={step} index={i}>
            {step}
          </AnimatedListItem>
        ))}
      </ol>
      <Button variant="outline" className="h-11 px-6" onClick={() => setRun((n: number) => n + 1)}>
        Replay
      </Button>
    </div>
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
          <div className="flex size-32 items-end rounded-xl border bg-card p-3 text-small shadow-card">shadow-card</div>
          <div className="flex size-32 items-end rounded-xl bg-card p-3 text-small shadow-float">shadow-float</div>
        </div>
      </Section>

      <Section title={t('styleguide.components')}>
        <ComponentStates />
      </Section>

      <Section title={t('styleguide.states')}>
        <StatesKit />
      </Section>

      <Section title={t('styleguide.recipeCard')}>
        <ul className={GRID}>
          {SAMPLE_RECIPES.map((r: RecipeSummary, i: number) => (
            <li key={r.id}>
              {/* The first card shows the Explore variant: the author and the favourite heart. */}
              <RecipeCard
                recipe={r}
                showAuthor={i === 0}
                {...(i === 0 ? { onToggleFavourite: (): void => undefined } : {})}
              />
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('styleguide.animatedList')}>
        <AnimatedListDemo />
      </Section>
    </main>
  );
}
