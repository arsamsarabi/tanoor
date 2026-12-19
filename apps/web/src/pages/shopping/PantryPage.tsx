import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Page, SectionTabs } from '@/components';
import { type ShoppingListSummary, useEnsurePantry, useOnline, useShoppingLists } from '@/hooks';
import { ExpiringPanel } from './ExpiringPanel';
import { PantryContents, PantrySkeleton } from './PantryContents';

/** Your pantry, then the pantries shared with you. Yours is made the first time there is none. */
export function PantryPage(): ReactElement {
  const { t } = useTranslation();
  const lists = useShoppingLists();
  const online = useOnline();
  const pantries = (lists.data ?? []).filter((l: ShoppingListSummary) => l.kind === 'pantry');
  const own = pantries.find((l: ShoppingListSummary) => l.isOwner);
  const shared = pantries.filter((l: ShoppingListSummary) => !l.isOwner);
  // Also when the lists can't be read, so your own pantry still shows.
  const ensured = useEnsurePantry(!own && (lists.data !== undefined || lists.isError));
  const id = own?.id ?? ensured.data;
  const retry = (): void => {
    void lists.refetch();
    void ensured.refetch();
  };

  return (
    <Page title={t('nav.shopping')} tabs={<SectionTabs section="shopping" />}>
      <p className="text-small text-muted-foreground">{t('shopping.pantry.intro')}</p>
      <ExpiringPanel />
      {id ? (
        <PantryContents listId={id} />
      ) : ensured.isError || !online ? (
        <LoadError message={t('shopping.pantry.loadError')} onRetry={retry} />
      ) : (
        <PantrySkeleton />
      )}
      {lists.isError && !lists.data && id ? (
        <LoadError message={t('households.shared.loadError')} onRetry={retry} />
      ) : null}
      {shared.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-section">{t('shopping.pantry.sharedTitle')}</h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {shared.map((l: ShoppingListSummary) => (
              <li key={l.id}>
                <Link
                  to="/shopping/$listId"
                  params={{ listId: l.id }}
                  className="flex min-h-16 flex-col justify-center rounded-xl px-4 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="font-medium break-words">{t('shopping.pantry.ownedBy', { name: l.ownerName })}</span>
                  <span className="text-small text-muted-foreground">
                    {t('shopping.pantry.inIt', { count: l.itemCount })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Page>
  );
}
