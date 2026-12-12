import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { GRID } from './RecipeCard';

/** Cards shaped like the grid: the tile, a title and a metadata line. */
export function RecipeGridSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      <div className={GRID}>
        {['w-3/4', 'w-1/2', 'w-2/3', 'w-3/5'].map((title: string) => (
          <div key={title} className="flex flex-col overflow-hidden rounded-xl border">
            <SkeletonBlock className="aspect-[4/3] rounded-none" />
            <div className="flex flex-col gap-2 p-4">
              <SkeletonBlock className={`h-5 ${title}`} />
              <SkeletonBlock className="h-4 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </ContentSkeleton>
  );
}

/**
 * "Load more" under a grid. While the next page loads the button stays (aria-disabled, so it keeps focus and
 * the press does nothing) and says so; a failure says so beside it and pressing again retries.
 */
export function LoadMoreButton({
  loading,
  failed,
  onClick,
}: {
  readonly loading: boolean;
  readonly failed: boolean;
  readonly onClick: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-2">
      {failed ? (
        <p role="alert" className="text-small">
          {t('filters.loadMoreError')}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="h-11 px-6"
        aria-disabled={loading}
        onClick={loading ? undefined : onClick}
      >
        {loading ? t('filters.loadingMore') : t('filters.loadMore')}
      </Button>
    </div>
  );
}
