import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';

/** Shaped like a recipe: title, byline, actions, the facts grid, then ingredients and method. */
export function RecipeSkeleton({ actions = true }: { readonly actions?: boolean }): ReactElement {
  const { t } = useTranslation();
  return (
    <ContentSkeleton label={t('auth.loading')}>
      <div className="flex flex-col gap-3">
        <SkeletonBlock className="h-9 w-2/3" />
        <SkeletonBlock className="h-5 w-1/3" />
      </div>
      {actions ? (
        <div className="flex gap-2">
          <SkeletonBlock className="h-11 w-20" />
          <SkeletonBlock className="h-11 w-24" />
          <SkeletonBlock className="h-11 w-20" />
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <SkeletonBlock className="h-11" />
        <SkeletonBlock className="h-11" />
        <SkeletonBlock className="h-11" />
      </div>
      {['h-4 w-3/5', 'h-4 w-4/5'].map((line: string) => (
        <div key={line} className="flex flex-col gap-3">
          <SkeletonBlock className="h-7 w-32" />
          <SkeletonBlock className={line} />
          <SkeletonBlock className="h-4 w-1/2" />
          <SkeletonBlock className="h-4 w-2/3" />
        </div>
      ))}
    </ContentSkeleton>
  );
}
