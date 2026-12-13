import { IconArrowLeft } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { EmptyState, FormError, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type ShoppingItem, useOnline, useShoppingList, useTickShoppingItem } from '@/hooks';
import { AddItemForm } from './AddItemForm';
import { ItemRow } from './ItemRow';
import { ItemSheet } from './ItemSheet';
import { ListActions } from './ListActions';

/** One shopping list: add, tick off, change and remove items. Items never move when ticked. */
export function ShoppingListPage({ listId }: { readonly listId: string }): ReactElement {
  const { t } = useTranslation();
  const list = useShoppingList(listId);
  const tick = useTickShoppingItem(listId);
  const online = useOnline();
  const [editing, setEditing] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const removed = useRef(false);
  const notFound = list.error instanceof ApiError && list.error.status === 404;
  const items = list.data?.itemListElement ?? [];
  const back = (
    <Link
      to="/shopping"
      className="inline-flex min-h-11 items-center gap-1 rounded-sm text-small underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
    >
      <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
      {t('shopping.list.back')}
    </Link>
  );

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
          <AddItemForm listId={listId} disabled={!online} />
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
                    onTick={(checked: boolean): void => tick.mutate({ itemId: item.id, checked })}
                    onEdit={(button: HTMLButtonElement): void => {
                      opener.current = button;
                      removed.current = false;
                      setEditing(item.id);
                    }}
                  />
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title={t('shopping.list.emptyTitle')} message={t('shopping.list.empty')} />
          )}
          <ListActions list={list.data} disabled={!online} />
          <ItemSheet
            listId={listId}
            item={items.find((i) => i.id === editing)}
            disabled={!online}
            onDone={(gone: boolean): void => {
              removed.current = gone;
              setEditing(null);
            }}
            onCloseAutoFocus={(e: Event): void => {
              // There is no SheetTrigger to return to: the row's button, or the title once the row is gone.
              e.preventDefault();
              const target = removed.current
                ? document.querySelector<HTMLElement>('[data-page-title]')
                : opener.current;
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
