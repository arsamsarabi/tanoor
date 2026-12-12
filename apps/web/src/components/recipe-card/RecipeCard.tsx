import { Link } from '@tanstack/react-router';
import { m } from 'motion/react';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo } from '@/components/photo';
import type { RecipeSummary } from '@/hooks';
import { duration } from '@/lib/duration';
import { easeOut, springSoft } from '@/lib/motion';

/** The library grid's columns: 1 below sm, 2 from sm, 3 from lg, 4 from xl (docs/design/guide.md, Library). */
export const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3 xl:grid-cols-4';

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

/** The tile's letter: the first character a reader sees (a whole emoji or accented letter), upper-cased. */
export function initial(name: string): string {
  const trimmed = name.trim();
  if (!graphemes) return [...trimmed][0]?.toLocaleUpperCase() ?? '';
  const [first] = graphemes.segment(trimmed);
  return first ? first.segment.toLocaleUpperCase() : '';
}

/**
 * One recipe in the library grid: one link named by the title, with the metadata and visibility as its description.
 * The tile shows the cover, or the recipe's first letter without one. It lifts on hover (spring) and the tile zooms (ease-out).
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
        variants={{ rest: { y: 0 }, lift: { y: -4 } }}
        transition={springSoft}
        // The ring sits on the card, not the link, so it moves with the lift.
        className="flex h-full flex-col overflow-hidden rounded-xl border bg-card group-focus-visible:ring-3 group-focus-visible:ring-ring"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          <m.div
            aria-hidden="true"
            variants={{ rest: { scale: 1 }, lift: { scale: 1.05 } }}
            transition={easeOut}
            className="flex size-full items-center justify-center font-heading text-[4.5rem] leading-none text-muted-foreground"
          >
            {/* Decorative: the link is named by the title. Without a cover (or while it can't load), the letter tile. */}
            {recipe.image ? (
              <Photo
                id={recipe.image}
                alt=""
                sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                className="size-full object-cover"
                fallback={initial(recipe.name)}
              />
            ) : (
              initial(recipe.name)
            )}
          </m.div>
          <span
            id={`${id}-visibility`}
            className="absolute start-3 top-3 rounded-full border bg-card px-2.5 py-0.5 text-small"
          >
            {t(`recipes.visibility.${recipe.visibility}`)}
          </span>
        </div>
        <div className="flex flex-col gap-1 p-4">
          <h2 id={`${id}-title`} className="font-heading text-card-title break-words">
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
