import { allowsAdding, canShareInto, type ResourceType, withAdding } from '@tanoor/core/households';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components/form-error';
import { LoadError } from '@/components/load-error';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { type Household, type ResourceGrant, useHouseholds, useResourceGrants, useSetShared } from '@/hooks';

/** For the owner of a recipe or collection: one switch per household they may share into. Saves at once. */
export function HouseholdShare({
  resourceType,
  resourceId,
  variant,
}: {
  readonly resourceType: ResourceType;
  readonly resourceId: string;
  /** A pantry is a shopping list to the server, but is worded as itself. */
  readonly variant?: 'pantry';
}): ReactElement {
  const { t } = useTranslation();
  const households = useHouseholds();
  const grants = useResourceGrants(resourceType, resourceId);
  const set = useSetShared();
  const retry = (): void => {
    void households.refetch();
    void grants.refetch();
  };
  const body = (): ReactElement => {
    if (households.isError || grants.isError)
      return <LoadError message={t('households.share.loadError')} onRetry={retry} />;
    if (!households.data || !grants.data)
      return (
        <ContentSkeleton>
          <SkeletonBlock className="h-11 w-full" />
        </ContentSkeleton>
      );
    const mine = households.data.filter((h: Household) => canShareInto(h.roleName));
    if (!mine.length)
      return (
        <p className="text-small">
          {t('households.share.none')}{' '}
          <Link to="/households" className="rounded-sm underline underline-offset-4">
            {t('households.title')}
          </Link>
        </p>
      );
    return (
      <ul className="flex flex-col gap-2">
        {mine.map((h: Household) => {
          const id = `share-household-${h.id}`;
          const grant = grants.data.find((g: ResourceGrant) => g.householdId === h.id);
          const change = { householdId: h.id, resourceType, resourceId };
          return (
            <li key={h.id} className="flex flex-col gap-1">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <Label htmlFor={id} className="text-base">
                  {t('households.share.with', { name: h.name })}
                </Label>
                <Switch
                  id={id}
                  checked={Boolean(grant)}
                  disabled={set.isPending}
                  onCheckedChange={(shared: boolean): void => set.mutate({ ...change, shared })}
                />
              </div>
              {resourceType === 'collection' && grant ? (
                <Select
                  value={allowsAdding(grant.permissions) ? 'add' : 'view'}
                  disabled={set.isPending}
                  onValueChange={(level: string): void =>
                    set.mutate({ ...change, shared: true, permissions: withAdding(grant.permissions, level === 'add') })
                  }
                >
                  <SelectTrigger className="min-h-11" aria-label={t('households.share.levelFor', { name: h.name })}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="view">{t('households.share.view')}</SelectItem>
                    <SelectItem value="add">{t('households.share.add')}</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  };
  return (
    <section aria-label={t('households.share.heading')} className="flex flex-col gap-3">
      <h3 className="font-medium">{t('households.share.heading')}</h3>
      <p className="text-small text-muted-foreground">{t(`households.share.about.${variant ?? resourceType}`)}</p>
      {set.isError ? <FormError message={t('households.share.saveError')} /> : null}
      {body()}
    </section>
  );
}
