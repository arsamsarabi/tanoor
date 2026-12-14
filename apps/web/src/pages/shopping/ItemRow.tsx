import { IconPencil } from '@tabler/icons-react';
import { type MouseEvent, type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { ShoppingItem } from '@/hooks';
import { cn } from '@/lib/utils';
import { todayIso } from '@/services';
import { amountText, expiryState } from '@/services/shopping';

/** One thing to buy. Everything but the edit button ticks it: a thumb in a shop needs a big target. */
export function ItemRow({
  item,
  disabled,
  readOnly,
  onTick,
  onEdit,
}: {
  readonly item: ShoppingItem;
  readonly disabled: boolean;
  /** A shared list the viewer may only look at: nothing to tick or edit. */
  readonly readOnly: boolean;
  readonly onTick: (checked: boolean) => void;
  readonly onEdit: (opener: HTMLButtonElement) => void;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const amount = amountText(item);
  return (
    <li className="flex items-center gap-2 pe-2">
      <label
        htmlFor={id}
        className={cn('flex min-h-14 min-w-0 flex-1 items-center gap-4 px-4 py-2', !readOnly && 'cursor-pointer')}
      >
        <Checkbox
          id={id}
          checked={item.checked}
          disabled={disabled || readOnly}
          className="size-7 [&_span>svg]:size-5"
          onCheckedChange={(checked: boolean | 'indeterminate'): void => onTick(checked === true)}
        />
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className={cn('max-w-full break-words', item.checked && 'text-muted-foreground line-through')}>
            {amount ? <strong className="tabular-nums">{amount} </strong> : null}
            {item.name}
          </span>
          {/* Not on a ticked item, so an optimistic tick hides it at once. */}
          {item.onHand && !item.checked ? (
            <>
              {' '}
              <span className="rounded-full bg-secondary px-2 py-0.5 text-small text-secondary-foreground">
                {t(
                  expiryState(item.onHandExpires, todayIso()) === 'expired'
                    ? 'shopping.list.alreadyHaveExpired'
                    : 'shopping.list.alreadyHave',
                )}
              </span>
            </>
          ) : null}
        </span>
      </label>
      {readOnly ? null : (
        <Button
          type="button"
          variant="ghost"
          className="size-11 shrink-0"
          disabled={disabled}
          aria-label={t('shopping.list.editNamed', { name: item.name })}
          onClick={(e: MouseEvent<HTMLButtonElement>): void => onEdit(e.currentTarget)}
        >
          <IconPencil aria-hidden />
        </Button>
      )}
    </li>
  );
}
