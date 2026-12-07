import { Link } from '@tanstack/react-router';
import { m } from 'motion/react';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { RecipeSummary } from '@/hooks';
import { springSoft } from '@/lib/motion';
import { duration } from './duration';

/** The tile's letter: the first character a reader sees (a whole emoji or accented letter), upper-cased. */
export function initial(name: string): string {
  const [first] = new Intl.Segmenter().segment(name.trim());
  return first ? first.segment.toLocaleUpperCase() : '';
}

/**
 * One recipe in the library grid: one link named by the title, with the metadata and visibility as its description.
 * Until covers arrive (E03) every card shows the no-photo tile. It lifts on hover and the tile zooms.
 */
export function RecipeCard({ recipe }: { readonly recipe: RecipeSummary }): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [diet] = recipe.suitableForDiet;
  const meta = [recipe.totalTime && duration(recipe.totalTime, t), diet && t(`recipes.diets.${diet}`)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link
      to="/recipes/$recipeId"
      params={{ recipeId: recipe.id }}
      aria-labelledby={`${id}-title`}
      aria-describedby={meta ? `${id}-meta ${id}-visibility` : `${id}-visibility`}
      className="group block h-full rounded-xl outline-none"
    >
      <m.div
        initial="rest"
        animate="rest"
        whileHover="lift"
        whileTap="press"
        variants={{ rest: { y: 0, scale: 1 }, lift: { y: -4 }, press: { scale: 0.97 } }}
        transition={springSoft}
        // The ring sits on the card, not the link, so it moves with the lift.
        className="flex h-full flex-col overflow-hidden rounded-xl border bg-card group-focus-visible:ring-3 group-focus-visible:ring-ring"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          <m.div
            aria-hidden="true"
            variants={{ rest: { scale: 1 }, lift: { scale: 1.05 } }}
            transition={springSoft}
            className="flex size-full items-center justify-center font-heading text-[4.5rem] leading-none text-muted-foreground"
          >
            {initial(recipe.name)}
          </m.div>
          <span
            id={`${id}-visibility`}
            className="absolute start-3 top-3 rounded-full border bg-card px-2.5 py-0.5 text-small"
          >
            {t(`recipes.visibility.${recipe.visibility}`)}
          </span>
        </div>
        <div className="flex flex-col gap-1 p-4">
          <h2 id={`${id}-title`} className="font-heading text-[1.0625rem]/[1.375rem] font-semibold break-words">
            {recipe.name}
          </h2>
          {meta ? (
            <p id={`${id}-meta`} className="text-small text-muted-foreground tabular-nums">
              {meta}
            </p>
          ) : null}
        </div>
      </m.div>
    </Link>
  );
}
