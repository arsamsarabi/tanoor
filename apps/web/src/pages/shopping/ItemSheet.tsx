import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react';
import { formatQuantity, parseQuantity } from '@tanoor/core/recipes';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { type ShoppingItem, useChangeShoppingItem, useRemoveShoppingItem } from '@/hooks';
import { stepAmount } from '@/services/shopping';

function ItemForm({
  listId,
  item,
  disabled,
  onDone,
}: {
  readonly listId: string;
  readonly item: ShoppingItem;
  readonly disabled: boolean;
  readonly onDone: (removed: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const change = useChangeShoppingItem(listId);
  const remove = useRemoveShoppingItem(listId);
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(item.quantity ? formatQuantity(item.quantity) : '');
  const [unit, setUnit] = useState(item.unitText ?? '');
  const [errors, setErrors] = useState<{ name?: string; amount?: string }>({});
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const quantity = amount.trim() ? parseQuantity(amount) : null;
    const next = {
      ...(name.trim() ? {} : { name: t('organisation.nameRequired') }),
      ...(amount.trim() && !quantity ? { amount: t('shopping.item.amountError') } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length) return;
    change.mutate(
      { itemId: item.id, patch: { name: name.trim(), quantity, unitText: unit.trim() || null } },
      { onSuccess: (): void => onDone(false) },
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6" noValidate>
      <TextField
        label={t('shopping.item.name')}
        value={name}
        maxLength={200}
        error={errors.name}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
      />
      <div className="flex items-start gap-2">
        <Button
          type="button"
          variant="outline"
          className="mt-6 size-11 shrink-0"
          aria-label={t('shopping.item.less')}
          onClick={(): void => setAmount((a: string) => stepAmount(a, -1))}
        >
          <IconMinus aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <TextField
            label={t('shopping.item.amount')}
            value={amount}
            error={errors.amount}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setAmount(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="mt-6 size-11 shrink-0"
          aria-label={t('shopping.item.more')}
          onClick={(): void => setAmount((a: string) => stepAmount(a, 1))}
        >
          <IconPlus aria-hidden />
        </Button>
      </div>
      <TextField
        label={t('shopping.item.unit')}
        value={unit}
        maxLength={40}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setUnit(e.target.value)}
      />
      <FormError message={change.isError || remove.isError ? t('organisation.saveError') : undefined} />
      <Button type="submit" className="h-11 self-start px-5" disabled={disabled || change.isPending}>
        {t('organisation.save')}
      </Button>
      <Button
        type="button"
        variant="destructive"
        className="h-11 self-start px-5"
        disabled={disabled || remove.isPending}
        onClick={(): void => remove.mutate(item.id, { onSuccess: (): void => onDone(true) })}
      >
        <IconTrash aria-hidden />
        {t('shopping.item.remove')}
      </Button>
    </form>
  );
}

/** Change an item's name, amount or unit, or take it off the list. Open while `item` is set. */
export function ItemSheet({
  listId,
  item,
  disabled,
  onDone,
  onCloseAutoFocus,
}: {
  readonly listId: string;
  readonly item: ShoppingItem | undefined;
  readonly disabled: boolean;
  /** Saved or closed (false), or the item was removed (true). */
  readonly onDone: (removed: boolean) => void;
  readonly onCloseAutoFocus: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={item !== undefined} onOpenChange={(open: boolean): void => void (open || onDone(false))}>
      <SheetContent
        side={side}
        closeLabel={t('shopping.item.close')}
        className="overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('shopping.item.title')}</SheetTitle>
          <SheetDescription>{t('shopping.item.intro')}</SheetDescription>
        </SheetHeader>
        {item ? <ItemForm key={item.id} listId={listId} item={item} disabled={disabled} onDone={onDone} /> : null}
      </SheetContent>
    </Sheet>
  );
}
