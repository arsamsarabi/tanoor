import { IconAlertTriangle, IconClock, IconTrash } from '@tabler/icons-react';
import { type MouseEvent, type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo } from '@/components/photo';
import { Button } from '@/components/ui/button';
import type { ShoppingItem } from '@/hooks';
import { formatDay } from '@/services';
import { amountText, expiryState } from '@/services/shopping';

const CHIP = 'inline-flex items-center gap-1 rounded-xl bg-secondary px-2 py-0.5 text-small text-secondary-foreground';

export const shortDate = (date: string): string => formatDay(date, { day: 'numeric', month: 'short', year: 'numeric' });

function Expiry({ expires, today }: { readonly expires: string; readonly today: string }): ReactElement {
  const { t } = useTranslation();
  const state = expiryState(expires, today);
  const date = shortDate(expires);
  if (state === 'dated') {
    return <span className="text-small text-muted-foreground">{t('shopping.pantry.expires', { date })}</span>;
  }
  const Icon = state === 'expired' ? IconAlertTriangle : IconClock;
  return (
    <span className={CHIP}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {t(state === 'expired' ? 'shopping.pantry.expired' : 'shopping.pantry.soon', { date })}
    </span>
  );
}

/** One thing in the pantry. The whole row opens it; the bin, above that, takes it out. */
export function PantryRow({
  item,
  today,
  canEdit,
  disabled,
  onOpen,
  onRemove,
}: {
  readonly item: ShoppingItem;
  readonly today: string;
  readonly canEdit: boolean;
  readonly disabled: boolean;
  readonly onOpen: (opener: HTMLButtonElement) => void;
  readonly onRemove: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const details = useId();
  const amount = amountText(item);
  return (
    <li className="relative flex min-h-14 items-center gap-2 pe-2 hover:bg-muted">
      <button
        type="button"
        className="absolute inset-0 cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
        aria-label={t('shopping.pantry.openNamed', { name: item.name })}
        aria-describedby={details}
        data-pantry-open={item.id}
        onClick={(e: MouseEvent<HTMLButtonElement>): void => onOpen(e.currentTarget)}
      />
      {item.image ? (
        <Photo id={item.image} alt="" sizes="3rem" className="ms-2 size-12 shrink-0 rounded-lg object-cover" />
      ) : null}
      <div id={details} className="flex min-w-0 flex-1 flex-col items-start gap-1 px-2 py-2 first:ps-4">
        <span className="max-w-full break-words">
          {amount ? <strong className="tabular-nums">{amount} </strong> : null}
          {item.name}
        </span>
        {item.expires ? <Expiry expires={item.expires} today={today} /> : null}
      </div>
      {canEdit ? (
        <Button
          type="button"
          variant="ghost"
          className="relative size-11 shrink-0"
          disabled={disabled}
          data-pantry-item={item.id}
          aria-label={t('shopping.pantry.removeNamed', { name: item.name })}
          onClick={onRemove}
        >
          <IconTrash aria-hidden />
        </Button>
      ) : null}
    </li>
  );
}
