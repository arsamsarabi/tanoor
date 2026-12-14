import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, FormError, HouseholdShareSheet, LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type ShoppingItem, useOnline, useRemoveShoppingItem, useShoppingList } from '@/hooks';
import { cn } from '@/lib/utils';
import { todayIso } from '@/services';
import { groupByPlace } from '@/services/shopping';
import { AddItemForm } from './AddItemForm';
import { PantryItemSheet, usePlaceName } from './PantryItemSheet';
import { PantryRow } from './PantryRow';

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

/** What is in one pantry, shelf by shelf. A household viewer only reads it. */
export function PantryContents({ listId }: { readonly listId: string }): ReactElement {
  const { t } = useTranslation();
  const list = useShoppingList(listId);
  const remove = useRemoveShoppingItem(listId);
  const online = useOnline();
  // What the last add found already there, until the next change.
  const [already, setAlready] = useState<{ name: string; updated: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const placeName = usePlaceName();

  if (!list.data) {
    return list.isError || !online ? (
      <LoadError message={t('shopping.pantry.loadError')} onRetry={() => void list.refetch()} />
    ) : (
      <PantrySkeleton />
    );
  }
  const { itemListElement: items, isOwner, canEdit, ownerName } = list.data;
  const groups = groupByPlace(items);
  const shown = groups.flatMap((g) => g.items);
  const today = todayIso();

  const drop = async (id: string): Promise<void> => {
    if (remove.isPending && remove.variables === id) return;
    const at = shown.findIndex((i: ShoppingItem) => i.id === id);
    const neighbour = (shown[at + 1] ?? shown[at - 1])?.id;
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
          onAdded={(added: ShoppingItem): void => {
            const before = items.find((i: ShoppingItem) => i.id === added.id);
            setAlready(
              before
                ? {
                    name: added.name,
                    updated:
                      JSON.stringify([before.quantity, before.unitText]) !==
                      JSON.stringify([added.quantity, added.unitText]),
                  }
                : null,
            );
          }}
        />
      ) : null}
      {remove.isError ? <FormError message={t('shopping.pantry.removeError')} /> : null}
      {/* Always there, so a screen reader hears the first add too. */}
      <p role="status" className={cn('text-small text-muted-foreground', !items.length && 'sr-only')}>
        {items.length
          ? already
            ? t(already.updated ? 'shopping.pantry.updated' : 'shopping.pantry.already', { name: already.name })
            : t(isOwner ? 'shopping.pantry.count' : 'shopping.pantry.countShared', { count: items.length })
          : null}
      </p>
      {items.length ? (
        groups.map((group) => (
          <section key={group.place ?? ''} className="flex flex-col gap-2">
            {/* No headings until something has a place. */}
            {groups.length > 1 || group.place ? <h2 className="text-group">{placeName(group.place)}</h2> : null}
            <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
              {group.items.map((item: ShoppingItem) => (
                <PantryRow
                  key={item.id}
                  item={item}
                  today={today}
                  canEdit={canEdit}
                  disabled={!online}
                  onOpen={(button: HTMLButtonElement): void => {
                    opener.current = button;
                    setAlready(null);
                    setOpen(item.id);
                  }}
                  onRemove={(): void => void drop(item.id)}
                />
              ))}
            </ul>
          </section>
        ))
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
      <PantryItemSheet
        listId={listId}
        item={items.find((i: ShoppingItem) => i.id === open)}
        editable={canEdit && online}
        onDone={(): void => setOpen(null)}
        onCloseAutoFocus={(e: Event): void => {
          // A changed place moves the row, so the button that opened the sheet may be a new one.
          e.preventDefault();
          const id = opener.current?.dataset.pantryOpen;
          const button = opener.current?.isConnected
            ? opener.current
            : document.querySelector<HTMLElement>(`[data-pantry-open="${id}"]`);
          button?.focus();
        }}
      />
    </>
  );
}
