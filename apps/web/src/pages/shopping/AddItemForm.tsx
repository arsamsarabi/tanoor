import { IconPlus } from '@tabler/icons-react';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { type ShoppingItem, useAddShoppingItem } from '@/hooks';
import { pantryName, parseItemLine } from '@/services/shopping';

/** One field, "2 kg potatoes". It keeps focus after adding, so a whole list can be typed in one go. */
export function AddItemForm({
  listId,
  disabled,
  pantry = false,
  onAdded,
}: {
  readonly listId: string;
  readonly disabled: boolean;
  /** A pantry keeps the name only: an amount with a unit is dropped. */
  readonly pantry?: boolean;
  readonly onAdded?: (item: ShoppingItem) => void;
}): ReactElement {
  const { t } = useTranslation();
  const add = useAddShoppingItem(listId);
  const [line, setLine] = useState('');
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    // A pantry keeps names only.
    const name = pantry ? pantryName(line) : null;
    const item = pantry ? name && { name } : parseItemLine(line);
    if (!item || add.isPending) return;
    // Cleared at once, so the next item can be typed while this one saves.
    setLine('');
    try {
      const added = await add.mutateAsync(item);
      onAdded?.(added);
    } catch {
      // The mutation holds the failure; the text comes back unless something else was typed meanwhile.
      setLine((now: string) => now || line);
    }
  };
  return (
    <form onSubmit={(e: FormEvent): void => void submit(e)} className="flex flex-col gap-2" noValidate>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label={t(pantry ? 'shopping.pantry.addLabel' : 'shopping.list.addLabel')}
            data-add-item
            value={line}
            maxLength={200}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(e: ChangeEvent<HTMLInputElement>): void => {
              setLine(e.target.value);
              add.reset();
            }}
            error={add.isError ? t('shopping.list.addError') : undefined}
          />
        </div>
        <Button type="submit" variant="outline" className="h-11 px-4" disabled={disabled || add.isPending}>
          <IconPlus aria-hidden />
          {t('shopping.list.add')}
        </Button>
      </div>
      <p className="text-small text-muted-foreground">
        {t(pantry ? 'shopping.pantry.addHint' : 'shopping.list.addHint')}
      </p>
    </form>
  );
}
