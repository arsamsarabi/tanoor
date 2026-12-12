import { Link } from '@tanstack/react-router';
import { m } from 'motion/react';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo, RecipePlaceholder } from '@/components/photo';
import type { RecipeSummary } from '@/hooks';
import { duration } from '@/lib/duration';
import { easeOut, springSoft } from '@/lib/motion';
import { FavouriteButton } from './FavouriteButton';

/** The library grid's columns: 1 below sm, 2 from sm, 3 from lg, 4 from xl (docs/design/guide.md, Library). */
export const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 lg:grid-cols-3 xl:grid-cols-4';

const SIZES = '(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw';

/**
 * One recipe in the library grid: one link named by the title, with the metadata and visibility as its description.
 * The tile shows the cover, or a watercolour placeholder without one. It lifts on hover (spring) and the tile zooms (ease-out).
 */
export function RecipeCard({
  recipe,
  showAuthor = false,
  onToggleFavourite,
  favouritePending = false,
}: {
  readonly recipe: RecipeSummary;
  /** Explore shows who wrote it; the library is all your own. */
  readonly showAuthor?: boolean;
  /** Given only to a signed-in viewer: shows the heart, which reads `recipe.isFavourite`. */
  readonly onToggleFavourite?: () => void;
  /** The heart is saving: it is disabled until the server answers. */
  readonly favouritePending?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [diet] = recipe.suitableForDiet;
  const meta = [recipe.totalTime && duration(recipe.totalTime, t), diet && t(`recipes.diets.${diet}`)]
    .filter(Boolean)
    .join(' · ');
  // Private is the default: only a shared recipe gets a chip, so the photos aren't covered by noise.
  const shared = recipe.visibility !== 'private';
  const describedBy = [
    meta ? `${id}-meta` : null,
    showAuthor ? `${id}-author` : null,
    shared ? `${id}-visibility` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    // The heart is a sibling of the link, not inside it: a button can't live in a link.
    <div className="relative h-full">
      <Link
        to="/recipes/$recipeId"
        params={{ recipeId: recipe.id }}
        aria-labelledby={`${id}-title`}
        aria-describedby={describedBy || undefined}
        className="group block h-full rounded-xl outline-none"
      >
        <m.div
          initial="rest"
          animate="rest"
          whileHover="lift"
          variants={{ rest: { y: 0 }, lift: { y: -4 } }}
          transition={springSoft}
          // The ring sits on the card, not the link, so it moves with the lift. The press is CSS `scale`, which
          // composes with Motion's lift (a separate property), and a whileTap here would give the div a tab stop.
          className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card transition-[scale,box-shadow] duration-150 group-hover:shadow-float ease-[cubic-bezier(0.22,1,0.36,1)] group-active:scale-[0.98] group-focus-visible:ring-3 group-focus-visible:ring-ring motion-reduce:group-active:scale-100"
        >
          <div className="relative aspect-[4/3] overflow-hidden bg-muted">
            <m.div
              aria-hidden="true"
              variants={{ rest: { scale: 1 }, lift: { scale: 1.05 } }}
              transition={easeOut}
              className="size-full"
            >
              {/* Decorative: the link is named by the title. Without a cover (or while it can't load), the placeholder. */}
              {recipe.image ? (
                <Photo
                  id={recipe.image}
                  alt=""
                  sizes={SIZES}
                  className="size-full object-cover"
                  fallback={<RecipePlaceholder seed={recipe.name} shape="tile" sizes={SIZES} className="size-full" />}
                />
              ) : (
                <RecipePlaceholder seed={recipe.name} shape="tile" sizes={SIZES} className="size-full" />
              )}
            </m.div>
            {shared ? (
              <span
                id={`${id}-visibility`}
                className="absolute start-3 top-3 rounded-full border bg-card px-2.5 py-0.5 text-small"
              >
                {t(`recipes.visibility.${recipe.visibility}`)}
              </span>
            ) : null}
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
            {showAuthor ? (
              <p id={`${id}-author`} className="text-small text-muted-foreground">
                {t('explore.by', { name: recipe.author.name })}
              </p>
            ) : null}
          </div>
        </m.div>
      </Link>
      {onToggleFavourite ? (
        <FavouriteButton isFavourite={recipe.isFavourite} onToggle={onToggleFavourite} pending={favouritePending} />
      ) : null}
    </div>
  );
}
