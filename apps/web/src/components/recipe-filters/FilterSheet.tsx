import { IconPlus, IconX } from '@tabler/icons-react';
import {
  ALLERGENS,
  type Allergen,
  DIFFICULTIES,
  type Difficulty,
  RESTRICTED_DIETS,
  type RestrictedDiet,
} from '@tanoor/core/recipes';
import { Direction } from 'radix-ui';
import { type ReactElement, type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MultiSelect } from '@/components/multi-select';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import type { RecipeFilters } from '@/schemas';

export interface FilterOption {
  readonly id: string;
  readonly name: string;
}

const ANY = 'any';
const MINUTES: readonly number[] = [15, 30, 45, 60, 120];
const MAX_INGREDIENTS = 8;

/** A labelled select whose first item, "Any …", clears the filter. */
function OptionSelect({
  label,
  anyLabel,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly anyLabel: string;
  readonly value: string | undefined;
  readonly options: readonly { value: string; label: string }[];
  readonly onChange: (value: string | undefined) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(v: string): void => onChange(v === ANY ? undefined : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map((o: { value: string; label: string }) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function IngredientField({
  ingredients,
  onChange,
}: {
  readonly ingredients: readonly string[];
  readonly onChange: (next: string[]) => void;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState('');
  const full = ingredients.length >= MAX_INGREDIENTS;
  const add = (): void => {
    const name = text.trim();
    if (name && !full && !ingredients.some((i: string) => i.toLowerCase() === name.toLowerCase()))
      onChange([...ingredients, name]);
    setText('');
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{t('filters.ingredient')}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          maxLength={60}
          aria-describedby={`${id}-hint`}
          onChange={(e: { target: { value: string } }): void => setText(e.target.value)}
          // Enter adds the ingredient; it must not apply the whole form.
          onKeyDown={(e: { key: string; preventDefault: () => void }): void => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 px-4"
          disabled={full || !text.trim()}
          onClick={add}
        >
          <IconPlus aria-hidden />
          {t('filters.ingredientAdd')}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-small text-muted-foreground">
        {full ? t('filters.ingredientLimit') : t('filters.ingredientHint')}
      </p>
      {ingredients.length ? (
        <ul className="flex flex-wrap gap-2">
          {ingredients.map((name: string) => (
            <li
              key={name}
              className="inline-flex items-center gap-1 rounded-full bg-secondary ps-3 text-small text-secondary-foreground"
            >
              {name}
              <button
                type="button"
                aria-label={t('filters.ingredientRemove', { name })}
                onClick={(): void => onChange(ingredients.filter((i: string) => i !== name))}
                className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <IconX aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function FilterForm({
  mode,
  filters,
  categories,
  tags,
  onApply,
}: {
  readonly mode: 'library' | 'explore';
  readonly filters: RecipeFilters;
  readonly categories: readonly FilterOption[];
  readonly tags: readonly FilterOption[];
  readonly onApply: (next: RecipeFilters) => void;
}): ReactElement {
  const { t } = useTranslation();
  const switchId = useId();
  // Edits stay in a draft until "Show recipes", so typing a cuisine doesn't reload the list per letter.
  const [draft, setDraft] = useState<RecipeFilters>(filters);
  const set = (patch: Partial<RecipeFilters>): void => setDraft((d: RecipeFilters) => ({ ...d, ...patch }));
  const names = (list: readonly FilterOption[]): { value: string; label: string }[] =>
    list.map((o: FilterOption) => ({ value: o.id, label: o.name }));
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e: { preventDefault: () => void }): void => {
        e.preventDefault();
        onApply(draft);
      }}
    >
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
        <OptionSelect
          label={t('filters.time')}
          anyLabel={t('filters.timeAny')}
          value={draft.maxMinutes?.toString()}
          options={MINUTES.map((m: number) => ({ value: String(m), label: t('filters.timeUpTo', { minutes: m }) }))}
          onChange={(v: string | undefined): void => set({ maxMinutes: v ? Number(v) : undefined })}
        />
        <OptionSelect
          label={t('filters.difficulty')}
          anyLabel={t('filters.difficultyAny')}
          value={draft.difficulty}
          options={DIFFICULTIES.map((d: Difficulty) => ({ value: d, label: t(`recipes.difficulty.${d}`) }))}
          onChange={(v: string | undefined): void => set({ difficulty: v as Difficulty | undefined })}
        />
        <TextField
          label={t('filters.cuisine')}
          value={draft.cuisine ?? ''}
          maxLength={200}
          onChange={(e: { target: { value: string } }): void => set({ cuisine: e.target.value || undefined })}
        />
        <IngredientField
          ingredients={draft.ingredient ?? []}
          onChange={(v: string[]): void => set({ ingredient: v })}
        />
        <p className="text-small text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
        <MultiSelect
          legend={t('filters.diet')}
          placeholder={t('preferences.chooseDiets')}
          options={RESTRICTED_DIETS}
          label={(o: RestrictedDiet): string => t(`recipes.diets.${o}`)}
          value={draft.diet ?? []}
          onChange={(v: RestrictedDiet[]): void => set({ diet: v })}
        />
        <MultiSelect
          legend={t('filters.allergenFree')}
          placeholder={t('preferences.chooseAllergens')}
          options={ALLERGENS}
          label={(o: Allergen): string => t(`recipes.allergens.${o}`)}
          value={draft.allergenFree ?? []}
          onChange={(v: Allergen[]): void => set({ allergenFree: v })}
        />
        {mode === 'library' ? (
          <>
            <OptionSelect
              label={t('filters.category')}
              anyLabel={t('filters.categoryAny')}
              value={draft.category}
              options={names(categories)}
              onChange={(v: string | undefined): void => set({ category: v })}
            />
            <OptionSelect
              label={t('filters.tag')}
              anyLabel={t('filters.tagAny')}
              value={draft.tag}
              options={names(tags)}
              onChange={(v: string | undefined): void => set({ tag: v })}
            />
            <div className="flex min-h-11 items-center gap-3">
              <Switch
                id={switchId}
                checked={draft.favourite === true}
                onCheckedChange={(on: boolean): void => set({ favourite: on ? true : undefined })}
              />
              <Label htmlFor={switchId}>{t('filters.favourites')}</Label>
            </div>
          </>
        ) : null}
      </div>
      <SheetFooter className="flex-row gap-2 border-t">
        <Button type="submit" className="h-11 flex-1 px-6">
          {t('filters.apply')}
        </Button>
        <Button type="button" variant="outline" className="h-11 px-6" onClick={(): void => setDraft({})}>
          {t('filters.clear')}
        </Button>
      </SheetFooter>
    </form>
  );
}

/** The filter form in a Sheet (it opens from the inline-end edge). Closed, it renders nothing, so each opening starts from the applied filters. */
export function FilterSheet({
  open,
  onOpenChange,
  trigger,
  ...form
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly trigger: ReactNode;
  readonly mode: 'library' | 'explore';
  readonly filters: RecipeFilters;
  readonly categories: readonly FilterOption[];
  readonly tags: readonly FilterOption[];
  readonly onApply: (next: RecipeFilters) => void;
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {trigger}
      <SheetContent side={side} closeLabel={t('filters.close')}>
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('filters.title')}</SheetTitle>
          <SheetDescription>{t('filters.intro')}</SheetDescription>
        </SheetHeader>
        <FilterForm {...form} />
      </SheetContent>
    </Sheet>
  );
}
