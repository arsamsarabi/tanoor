import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, LoadError, NameForm, Page, SectionTabs } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { type ShoppingListSummary, useCreateShoppingList, useOnline, useShoppingLists } from '@/hooks';

/** The signed-in cook's shopping lists and those shared with them: start one, or open one. */
export function ShoppingListsPage(): ReactElement {
  const { t } = useTranslation();
  const lists = useShoppingLists();
  const create = useCreateShoppingList();
  const navigate = useNavigate();
  const online = useOnline();
  // A pantry has its own tab.
  const shoppable = lists.data?.filter((l: ShoppingListSummary) => l.kind === 'list');

  const left = (l: ShoppingListSummary): string => {
    if (l.itemCount === 0) return t('shopping.lists.nothing');
    if (l.uncheckedCount === 0) return t('shopping.lists.allBought');
    return t('shopping.lists.toBuy', { count: l.uncheckedCount });
  };

  return (
    <Page title={t('nav.shopping')} tabs={<SectionTabs section="shopping" />}>
      <div className="flex flex-col gap-2">
        <NameForm
          label={t('shopping.lists.nameLabel')}
          submitLabel={t('shopping.lists.add')}
          disabled={!online}
          onSubmit={async (name: string): Promise<void> => {
            const { id } = await create.mutateAsync(name);
            await navigate({ to: '/shopping/$listId', params: { listId: id } });
          }}
        />
        {online ? null : <p className="text-small text-muted-foreground">{t('shopping.offline')}</p>}
      </div>
      {shoppable ? (
        shoppable.length ? (
          <ul className="flex flex-col divide-y rounded-xl border">
            {shoppable.map((l: ShoppingListSummary) => (
              <li key={l.id}>
                <Link
                  to="/shopping/$listId"
                  params={{ listId: l.id }}
                  className="flex min-h-16 flex-col justify-center rounded-xl px-4 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="font-medium break-words">{l.name}</span>
                  <span className="text-small text-muted-foreground">
                    {l.isOwner ? left(l) : t('shopping.lists.sharedBy', { name: l.ownerName, left: left(l) })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t('shopping.lists.emptyTitle')} message={t('shopping.lists.empty')} />
        )
      ) : lists.isError ? (
        <LoadError message={t('shopping.lists.loadError')} onRetry={() => void lists.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2, 3].map((n: number) => (
            <SkeletonBlock key={n} className="h-16 w-full" />
          ))}
        </ContentSkeleton>
      )}
    </Page>
  );
}
