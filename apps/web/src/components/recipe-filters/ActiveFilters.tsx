import { IconX } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { RecipeFilters } from '@/schemas';
import { type FilterChip, filterChips } from '@/services/recipe-search';
import type { FilterOption } from './FilterSheet';

/** The chip's words. Category and tag chips need the names (the URL only holds ids). */
function chipLabel(
  chip: FilterChip,
  filters: RecipeFilters,
  names: { categories: readonly FilterOption[]; tags: readonly FilterOption[] },
  t: TFunction,
): string {
  const named = (list: readonly FilterOption[], id: string | undefined): string =>
    list.find((o: FilterOption) => o.id === id)?.name ?? '…';
  switch (chip.key) {
    case 'maxMinutes':
      return t('filters.chip.maxMinutes', { minutes: filters.maxMinutes });
    case 'difficulty':
      return t(`recipes.difficulty.${filters.difficulty}`);
    case 'cuisine':
      return filters.cuisine ?? '';
    case 'ingredient':
      return t('filters.chip.ingredient', { name: chip.value });
    case 'diet':
      return t(`recipes.diets.${chip.value}`);
    case 'allergenFree':
      return t('filters.chip.allergenFree', { name: t(`recipes.allergens.${chip.value}`) });
    case 'category':
      return named(names.categories, filters.category);
    case 'tag':
      return named(names.tags, filters.tag);
    case 'favourite':
      return t('filters.chip.favourite');
  }
}

/** One removable chip per active filter, then Clear all. Renders nothing when no filter is on. */
export function ActiveFilters({
  filters,
  categories,
  tags,
  onRemove,
  onClear,
}: {
  readonly filters: RecipeFilters;
  readonly categories: readonly FilterOption[];
  readonly tags: readonly FilterOption[];
  readonly onRemove: (chip: FilterChip) => void;
  readonly onClear: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const chips = filterChips(filters);
  if (!chips.length) return null;
  return (
    <ul aria-label={t('filters.active')} className="flex flex-wrap items-center gap-2">
      {chips.map((chip: FilterChip) => {
        const label = chipLabel(chip, filters, { categories, tags }, t);
        return (
          <li
            key={`${chip.key}:${chip.value ?? ''}`}
            className="inline-flex items-center rounded-full bg-secondary ps-3 text-small text-secondary-foreground"
          >
            {label}
            <button
              type="button"
              aria-label={t('filters.remove', { label })}
              onClick={(): void => onRemove(chip)}
              className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <IconX aria-hidden />
            </button>
          </li>
        );
      })}
      <li>
        <Button type="button" variant="ghost" className="h-11 px-3" onClick={onClear}>
          {t('filters.clear')}
        </Button>
      </li>
    </ul>
  );
}
