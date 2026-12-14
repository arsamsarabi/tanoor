import { IconArrowLeft } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { EmptyState, FormError, HouseholdShareSheet, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type ShoppingItem, useOnline, useShoppingList, useTickShoppingItem } from '@/hooks';
import { AddItemForm } from './AddItemForm';
import { ItemRow } from './ItemRow';
import { ItemSheet } from './ItemSheet';
import { ListActions } from './ListActions';
import { PantryContents } from './PantryContents';

/**
 * One shopping list: add, tick off, change and remove items. Items never move when ticked. A household viewer only
 * reads it; only the owner renames, deletes or shares it.
 */
export function ShoppingListPage({ listId }: { readonly listId: string }): ReactElement {
  const { t } = useTranslation();
  const list = useShoppingList(listId);
  const tick = useTickShoppingItem(listId);
  const online = useOnline();
  const [editing, setEditing] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const notFound = list.error instanceof ApiError && list.error.status === 404;
  const items = list.data?.itemListElement ?? [];
  const canEdit = list.data?.canEdit ?? false;
  // Only once the list is known: a 404 says nothing about what kind it was.
  const pantry = !notFound && list.data?.kind === 'pantry';
  const back = (
    <Link
      to={pantry ? '/shopping/pantry' : '/shopping'}
      className="inline-flex min-h-11 items-center gap-1 rounded-sm text-small underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
    >
      <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
      {t(pantry ? 'shopping.pantry.back' : 'shopping.list.back')}
    </Link>
  );

  if (pantry && list.data) {
    return (
      <Page
        title={
          list.data.isOwner ? t('shopping.pantry.title') : t('shopping.pantry.ownedBy', { name: list.data.ownerName })
        }
        before={back}
      >
        <PantryContents listId={listId} />
      </Page>
    );
  }

  return (
    <Page
      title={notFound ? t('shopping.list.notFoundTitle') : (list.data?.name ?? t('shopping.list.one'))}
      before={back}
    >
      {notFound ? (
        <EmptyState message={t('shopping.list.notFound')} />
      ) : list.data ? (
        <>
          {online ? null : <p className="text-small text-muted-foreground">{t('shopping.offline')}</p>}
          {list.data.isOwner ? null : (
            <p className="text-small text-muted-foreground">
              {t(canEdit ? 'shopping.list.sharedBy' : 'shopping.list.sharedByReadOnly', { name: list.data.ownerName })}
            </p>
          )}
          {canEdit ? <AddItemForm listId={listId} disabled={!online} /> : null}
          {tick.isError ? <FormError message={t('organisation.saveError')} /> : null}
          {items.length ? (
            <>
              <p role="status" className="text-small text-muted-foreground">
                {t('shopping.list.progress', { left: items.filter((i) => !i.checked).length, total: items.length })}
              </p>
              <ul className="flex flex-col divide-y rounded-xl border">
                {items.map((item: ShoppingItem) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    disabled={!online}
                    readOnly={!canEdit}
                    onTick={(checked: boolean): void => tick.mutate({ itemId: item.id, checked })}
                    onEdit={(button: HTMLButtonElement): void => {
                      opener.current = button;
                      setEditing(item.id);
                    }}
                  />
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              title={t('shopping.list.emptyTitle')}
              message={t(canEdit ? 'shopping.list.empty' : 'shopping.list.emptyReadOnly')}
            />
          )}
          {list.data.isOwner ? (
            <ListActions list={list.data} disabled={!online}>
              <HouseholdShareSheet resourceType="shoppingList" resourceId={listId} name={list.data.name} />
            </ListActions>
          ) : null}
          <ItemSheet
            listId={listId}
            item={canEdit ? items.find((i) => i.id === editing) : undefined}
            disabled={!online}
            onDone={(): void => setEditing(null)}
            onCloseAutoFocus={(e: Event): void => {
              // There is no SheetTrigger to return to: the row's button, or the title once the row is gone.
              e.preventDefault();
              const target = opener.current?.isConnected
                ? opener.current
                : document.querySelector<HTMLElement>('[data-page-title]');
              target?.focus();
            }}
          />
        </>
      ) : list.isError ? (
        <LoadError message={t('shopping.list.loadError')} onRetry={() => void list.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2, 3, 4].map((n: number) => (
            <SkeletonBlock key={n} className="h-14 w-full" />
          ))}
        </ContentSkeleton>
      )}
    </Page>
  );
}
