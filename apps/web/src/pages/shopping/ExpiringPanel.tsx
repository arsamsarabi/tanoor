import { IconAlertTriangle, IconClock } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useExpiringPantry } from '@/hooks';
import { todayIso } from '@/services';
import { expiryState } from '@/services/shopping';
import { shortDate } from './PantryRow';

/** What in every pantry you may view is past its date or within your reminder lead time; nothing when none is. */
export function ExpiringPanel(): ReactElement | null {
  const { t } = useTranslation();
  const today = todayIso();
  const expiring = useExpiringPantry(today);
  const items = expiring.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="expiring-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 id="expiring-title" className="font-heading text-section">
        {t(`shopping.pantry.expiring.title${items.length === 1 ? 'One' : 'Other'}`, { count: items.length })}
      </h2>
      <ul className="flex flex-col divide-y">
        {items.map((i) => {
          const expired = expiryState(i.expires, today) === 'expired';
          const Icon = expired ? IconAlertTriangle : IconClock;
          return (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <Link
                to="/shopping/$listId"
                params={{ listId: i.listId }}
                className="min-w-0 break-words font-medium underline-offset-2 hover:underline focus-visible:ring-3 focus-visible:ring-ring"
              >
                {i.name}
              </Link>
              <span className="inline-flex items-center gap-1 text-small text-muted-foreground">
                <Icon aria-hidden className="size-3.5 shrink-0" />
                {t(expired ? 'shopping.pantry.expired' : 'shopping.pantry.soon', { date: shortDate(i.expires) })}
              </span>
              {i.isOwn ? null : (
                <span className="text-small text-muted-foreground">
                  {t('shopping.pantry.ownedBy', { name: i.ownerName })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
