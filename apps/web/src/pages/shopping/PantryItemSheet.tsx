import { formatQuantity, parseQuantity } from '@tanoor/core/recipes';
import { PANTRY_PLACES } from '@tanoor/core/shopping';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, TextField } from '@/components';
import { Photo } from '@/components/photo';
import { PhotoPicker } from '@/components/photo-picker';
import { PillChoice } from '@/components/pill-choice';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { type ShoppingItem, type ShoppingItemPatch, useChangeShoppingItem, useUploadingPhoto } from '@/hooks';
import { amountText } from '@/services/shopping';
import { AmountFields } from './AmountFields';
import { shortDate } from './PantryRow';

const isPreset = (place: string | null): boolean => (PANTRY_PLACES as readonly (string | null)[]).includes(place);

/** A place as shown: the presets are translated, the cook's own words are not. */
export function usePlaceName(): (place: string | null) => string {
  const { t } = useTranslation();
  return (place: string | null): string => {
    if (place === null) return t('shopping.pantry.noPlace');
    return isPreset(place) ? t(`shopping.pantry.places.${place}`) : place;
  };
}

function Details({ item }: { readonly item: ShoppingItem }): ReactElement {
  const { t } = useTranslation();
  const placeName = usePlaceName();
  const rows: [string, string][] = [
    [t('shopping.item.amount'), amountText(item)],
    [t('shopping.pantry.expiryLabel'), item.expires ? shortDate(item.expires) : ''],
    [t('shopping.pantry.placeLabel'), item.location ? placeName(item.location) : ''],
    [t('shopping.pantry.notes'), item.description ?? ''],
  ];
  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      {item.image ? (
        <Photo
          id={item.image}
          alt={t('shopping.pantry.photoAlt', { name: item.name })}
          sizes="24rem"
          className="w-full rounded-xl"
        />
      ) : null}
      <dl className="flex flex-col gap-3">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]: [string, string]) => (
            <div key={label}>
              <dt className="text-small text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-wrap break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

function ItemForm({
  listId,
  item,
  onDone,
}: {
  readonly listId: string;
  readonly item: ShoppingItem;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const notesId = useId();
  const change = useChangeShoppingItem(listId);
  const uploading = useUploadingPhoto();
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(item.quantity ? formatQuantity(item.quantity) : '');
  const [unit, setUnit] = useState(item.unitText ?? '');
  const [expires, setExpires] = useState(item.expires ?? '');
  const [place, setPlace] = useState(
    item.location === null ? 'none' : isPreset(item.location) ? item.location : 'other',
  );
  const [ownPlace, setOwnPlace] = useState(isPreset(item.location) ? '' : (item.location ?? ''));
  const [notes, setNotes] = useState(item.description ?? '');
  const [image, setImage] = useState(item.image);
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
    const location = place === 'none' ? null : place === 'other' ? ownPlace.trim() || null : place;
    const now = {
      name: name.trim(),
      quantity,
      unitText: unit.trim() || null,
      expires: expires || null,
      location,
      description: notes.trim() || null,
      image,
    };
    // Only what was changed, so saving a note can't undo what someone else in the household just did.
    const patch: ShoppingItemPatch = Object.fromEntries(
      Object.entries(now).filter(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(item[key as keyof typeof now]),
      ),
    );
    if (Object.keys(patch).length) change.mutate({ itemId: item.id, patch }, { onSuccess: onDone });
    else onDone();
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
      <AmountFields amount={amount} unit={unit} error={errors.amount} onAmount={setAmount} onUnit={setUnit} />
      <TextField
        label={t('shopping.pantry.expiryLabel')}
        type="date"
        value={expires}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setExpires(e.target.value)}
      />
      <PillChoice
        legend={t('shopping.pantry.placeLabel')}
        value={place}
        onChange={setPlace}
        options={[
          ['none', t('shopping.pantry.placeNone')],
          ...PANTRY_PLACES.map((p) => [p, t(`shopping.pantry.places.${p}`)] as const),
          ['other', t('shopping.pantry.placeOther')],
        ]}
      />
      {place === 'other' ? (
        <TextField
          label={t('shopping.pantry.placeCustom')}
          value={ownPlace}
          maxLength={40}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setOwnPlace(e.target.value)}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor={notesId}>{t('shopping.pantry.notes')}</Label>
        <Textarea
          id={notesId}
          value={notes}
          maxLength={1000}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setNotes(e.target.value)}
        />
      </div>
      <PhotoPicker
        value={image}
        onChange={setImage}
        label={t('shopping.pantry.photoAdd')}
        alt={t('shopping.pantry.photoAlt', { name: item.name })}
      />
      <FormError message={change.isError ? change.error.message || t('organisation.saveError') : undefined} />
      <Button type="submit" className="h-11 self-start px-5" disabled={change.isPending || uploading}>
        {t('organisation.save')}
      </Button>
    </form>
  );
}

/** Everything about one pantry item: a form if you may change it, otherwise to read. Open while `item` is set. */
export function PantryItemSheet({
  listId,
  item,
  editable,
  onDone,
  onCloseAutoFocus,
}: {
  readonly listId: string;
  readonly item: ShoppingItem | undefined;
  /** False for a household viewer, and offline. */
  readonly editable: boolean;
  readonly onDone: () => void;
  readonly onCloseAutoFocus: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={item !== undefined} onOpenChange={(open: boolean): void => void (open || onDone())}>
      <SheetContent
        side={side}
        closeLabel={t('shopping.item.close')}
        className="overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-section break-words">{item?.name}</SheetTitle>
          <SheetDescription>{t('shopping.pantry.sheetIntro')}</SheetDescription>
        </SheetHeader>
        {item ? (
          editable ? (
            <ItemForm key={item.id} listId={listId} item={item} onDone={onDone} />
          ) : (
            <Details item={item} />
          )
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
