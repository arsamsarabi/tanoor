import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError, LoadMoreButton } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type SharedResource, useHouseholdShared, useLoadMore, useSetShared } from '@/hooks';

const LINK =
  'rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring';

function SharedLink({ resource: s, name }: { readonly resource: SharedResource; readonly name: string }): ReactElement {
  switch (s.resourceType) {
    case 'recipe':
      return (
        <Link to="/recipes/$recipeId" params={{ recipeId: s.resourceId }} className={LINK}>
          {name}
        </Link>
      );
    case 'collection':
      return (
        <Link to="/collections/$collectionId" params={{ collectionId: s.resourceId }} className={LINK}>
          {name}
        </Link>
      );
    case 'shoppingList':
      return (
        <Link to="/shopping/$listId" params={{ listId: s.resourceId }} className={LINK}>
          {name}
        </Link>
      );
  }
}

/** What people have shared with this household; you can take back your own here. */
export function SharedCard({ householdId }: { readonly householdId: string }): ReactElement {
  const { t } = useTranslation();
  const shared = useHouseholdShared(householdId);
  const set = useSetShared();
  const list = useRef<HTMLUListElement>(null);
  const items = shared.data?.pages.flatMap((p) => p.items);
  const loadMore = useLoadMore(list, items?.length ?? 0, shared.fetchNextPage);
  return (
    <SettingsCard title={t('households.shared.title')} description={t('households.shared.intro')}>
      {set.isError ? <FormError message={t('households.share.saveError')} /> : null}
      {items ? (
        items.length ? (
          <ul ref={list} className="flex flex-col divide-y">
            {items.map((s: SharedResource) => {
              // A pantry has no name of its own: the stored one is not translated.
              const name = s.isPantry ? t('shopping.pantry.title') : s.name;
              return (
                <li key={`${s.resourceType}-${s.resourceId}`} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <SharedLink resource={s} name={name} />
                    <span className="text-small text-muted-foreground">
                      {t(`households.shared.${s.isPantry ? 'pantry' : s.resourceType}`, { name: s.ownerName })}
                      {s.resourceType === 'collection' && !s.isOwner && s.permissionType === 'WritePermission'
                        ? ` · ${t('households.shared.canAdd')}`
                        : null}
                    </span>
                  </div>
                  {s.isOwner ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 px-4"
                      disabled={set.isPending}
                      aria-label={t('households.shared.stopNamed', { name })}
                      onClick={() =>
                        set.mutate({
                          householdId,
                          resourceType: s.resourceType,
                          resourceId: s.resourceId,
                          shared: false,
                        })
                      }
                    >
                      {t('households.shared.stop')}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-small">{t('households.shared.none')}</p>
        )
      ) : shared.isError ? (
        <LoadError message={t('households.shared.loadError')} onRetry={() => void shared.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-11 w-full" />
        </ContentSkeleton>
      )}
      {shared.hasNextPage ? (
        <LoadMoreButton
          loading={shared.isFetchingNextPage}
          failed={shared.isFetchNextPageError}
          onClick={(): void => void loadMore()}
        />
      ) : null}
    </SettingsCard>
  );
}
