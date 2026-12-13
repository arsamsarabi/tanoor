import type { ReactElement } from 'react';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';

/** Shaped like a recipe: the band and title card with its actions, then ingredients beside the method. */
export function RecipeSkeleton({ actions = true }: { readonly actions?: boolean }): ReactElement {
  return (
    <ContentSkeleton>
      <SkeletonBlock className="-mx-4 h-28 rounded-none md:mx-0 md:h-40 md:rounded-xl" />
      <div className="-mt-18 flex flex-col gap-4 rounded-xl border bg-card p-5 md:mx-6 md:p-8">
        <SkeletonBlock className="h-11 w-2/3 md:h-14" />
        <SkeletonBlock className="h-5 w-1/2" />
        <div className="flex gap-6 border-t pt-5">
          <SkeletonBlock className="h-11 w-16" />
          <SkeletonBlock className="h-11 w-16" />
          <SkeletonBlock className="h-11 w-16" />
        </div>
        {actions ? (
          <div className="flex gap-2 border-t pt-5">
            <SkeletonBlock className="h-11 w-24" />
            <SkeletonBlock className="h-11 w-11 sm:w-20" />
            <SkeletonBlock className="ms-auto h-11 w-36" />
          </div>
        ) : null}
      </div>
      <div className="mt-6 grid items-start gap-12 md:grid-cols-[1fr_1.6fr] md:gap-10">
        <div className="flex flex-col gap-3 rounded-xl border p-5">
          <SkeletonBlock className="h-7 w-32" />
          <SkeletonBlock className="h-4 w-3/5" />
          <SkeletonBlock className="h-4 w-4/5" />
          <SkeletonBlock className="h-4 w-1/2" />
        </div>
        <div className="flex flex-col gap-3">
          <SkeletonBlock className="h-7 w-32" />
          <SkeletonBlock className="h-5 w-4/5" />
          <SkeletonBlock className="h-5 w-2/3" />
          <SkeletonBlock className="h-5 w-3/4" />
        </div>
      </div>
    </ContentSkeleton>
  );
}
