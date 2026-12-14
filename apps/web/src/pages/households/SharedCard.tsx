import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type SharedResource, useHouseholdShared, useSetShared } from '@/hooks';

const LINK =
  'rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring';

/** What people have shared with this household; you can take back your own here. */
export function SharedCard({ householdId }: { readonly householdId: string }): ReactElement {
  const { t } = useTranslation();
  const shared = useHouseholdShared(householdId);
  const set = useSetShared();
  return (
    <SettingsCard title={t('households.shared.title')} description={t('households.shared.intro')}>
      {set.isError ? <FormError message={t('households.share.saveError')} /> : null}
      {shared.data ? (
        shared.data.length ? (
          <ul className="flex flex-col divide-y">
            {shared.data.map((s: SharedResource) => (
              <li key={`${s.resourceType}-${s.resourceId}`} className="flex flex-wrap items-center gap-2 py-2">
                <div className="flex min-w-0 flex-1 flex-col">
                  {s.resourceType === 'recipe' ? (
                    <Link to="/recipes/$recipeId" params={{ recipeId: s.resourceId }} className={LINK}>
                      {s.name}
                    </Link>
                  ) : (
                    <Link to="/collections/$collectionId" params={{ collectionId: s.resourceId }} className={LINK}>
                      {s.name}
                    </Link>
                  )}
                  <span className="text-small text-muted-foreground">
                    {t(`households.shared.${s.resourceType}`, { name: s.ownerName })}
                  </span>
                </div>
                {s.isOwner ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4"
                    disabled={set.isPending}
                    aria-label={t('households.shared.stopNamed', { name: s.name })}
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
            ))}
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
    </SettingsCard>
  );
}
