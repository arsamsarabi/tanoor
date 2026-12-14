import { IconTrash } from '@tabler/icons-react';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, FormError, HouseholdShareSheet, LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type ShoppingItem, useOnline, useRemoveShoppingItem, useShoppingList } from '@/hooks';
import { cn } from '@/lib/utils';
import { AddItemForm } from './AddItemForm';

export function PantrySkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {[1, 2, 3, 4].map((n: number) => (
        <SkeletonBlock key={n} className="h-14 w-full" />
      ))}
    </ContentSkeleton>
  );
}

/** Where focus goes after a removal: the next row's bin, else the previous one, else the add field. */
function focusAfterRemove(neighbour: string | undefined): void {
  const bin = neighbour ? document.querySelector<HTMLElement>(`[data-pantry-item="${neighbour}"]`) : null;
  (bin ?? document.querySelector<HTMLElement>('[data-add-item]'))?.focus();
}

/** What is in one pantry: names only, added and removed. A household viewer only reads it. */
export function PantryContents({ listId }: { readonly listId: string }): ReactElement {
  const { t } = useTranslation();
  const list = useShoppingList(listId);
  const remove = useRemoveShoppingItem(listId);
  const online = useOnline();
  // The name the last add found already there, until the next change.
  const [already, setAlready] = useState<string | null>(null);

  if (!list.data) {
    return list.isError || !online ? (
      <LoadError message={t('shopping.pantry.loadError')} onRetry={() => void list.refetch()} />
    ) : (
      <PantrySkeleton />
    );
  }
  const { itemListElement: items, isOwner, canEdit, ownerName } = list.data;

  const drop = async (id: string): Promise<void> => {
    if (remove.isPending && remove.variables === id) return;
    const at = items.findIndex((i: ShoppingItem) => i.id === id);
    const neighbour = (items[at + 1] ?? items[at - 1])?.id;
    setAlready(null);
    try {
      await remove.mutateAsync(id);
    } catch {
      // The mutation holds the failure, shown above the rows.
      return;
    }
    focusAfterRemove(neighbour);
  };

  return (
    <>
      {online ? null : <p className="text-small text-muted-foreground">{t('shopping.offline')}</p>}
      {isOwner ? null : (
        <p className="text-small text-muted-foreground">
          {t(canEdit ? 'shopping.list.sharedBy' : 'shopping.list.sharedByReadOnly', { name: ownerName })}
        </p>
      )}
      {canEdit ? (
        <AddItemForm
          listId={listId}
          disabled={!online}
          pantry
          onAdded={(added: ShoppingItem): void =>
            setAlready(items.some((i: ShoppingItem) => i.id === added.id) ? added.name : null)
          }
        />
      ) : null}
      {remove.isError ? <FormError message={t('shopping.pantry.removeError')} /> : null}
      {/* Always there, so a screen reader hears the first add too. */}
      <p role="status" className={cn('text-small text-muted-foreground', !items.length && 'sr-only')}>
        {items.length
          ? already
            ? t('shopping.pantry.already', { name: already })
            : t(isOwner ? 'shopping.pantry.count' : 'shopping.pantry.countShared', { count: items.length })
          : null}
      </p>
      {items.length ? (
        <ul className="flex flex-col divide-y rounded-xl border">
          {items.map((item: ShoppingItem) => (
            <li key={item.id} className="flex min-h-14 items-center gap-2 pe-2">
              <span className="min-w-0 flex-1 break-words px-4 py-2">{item.name}</span>
              {canEdit ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11 shrink-0"
                  disabled={!online}
                  data-pantry-item={item.id}
                  aria-label={t('shopping.pantry.removeNamed', { name: item.name })}
                  onClick={(): void => void drop(item.id)}
                >
                  <IconTrash aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : isOwner ? (
        <EmptyState title={t('shopping.pantry.emptyTitle')} message={t('shopping.pantry.empty')} />
      ) : (
        <EmptyState message={t('shopping.pantry.emptyShared')} />
      )}
      {isOwner ? (
        <div>
          <HouseholdShareSheet
            resourceType="shoppingList"
            resourceId={listId}
            name={t('shopping.pantry.title')}
            variant="pantry"
          />
        </div>
      ) : null}
    </>
  );
}
