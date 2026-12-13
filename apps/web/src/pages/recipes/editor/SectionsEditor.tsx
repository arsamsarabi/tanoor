import { IconArrowDown, IconArrowUp, IconDots, IconPlus, IconTrash } from '@tabler/icons-react';
import { RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, ReactElement, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { addItem, firstNumbers, moveItem, newSection, removeItem, type SectionDraft } from '@/services';

type Sections<T> = readonly SectionDraft<T>[];

interface Props<T extends { id: string }> {
  readonly sections: Sections<T>;
  readonly onChange: (sections: Sections<T>) => void;
  readonly newItem: () => T;
  /** i18n key prefix with `item`, `add`, `moveUp`, `moveDown` and `remove` (each takes `{{n}}` but `add`). */
  readonly copy: 'recipes.editor.ingredients' | 'recipes.editor.steps';
  readonly renderItem: (item: T, n: number) => ReactNode;
  /** Extra entries for a line's ⋯ menu, above Move and Remove. */
  readonly menuItems?: (item: T, n: number) => ReactNode;
  /** Extra buttons beside a group's Add button. */
  readonly groupActions?: (section: SectionDraft<T>) => ReactNode;
}

/** Grouped, reorderable, numbered lines (ingredients or steps). Lines are numbered across groups; Move buttons stay within a group. */
export function SectionsEditor<T extends { id: string }>({
  sections,
  onChange,
  newItem,
  copy,
  renderItem,
  menuItems,
  groupActions,
}: Props<T>): ReactElement {
  const { t } = useTranslation();
  const starts = firstNumbers(sections.map((s: SectionDraft<T>) => s.items.length));
  // The removed line took focus with it: give it to the next line's legend, else to the group's Add button.
  const remove = (section: SectionDraft<T>, index: number): void => {
    const next = section.items[index + 1];
    flushSync((): void => onChange(removeItem(sections, section.items[index]?.id ?? '')));
    document.getElementById(next ? `${next.id}-more` : `${section.key}-add`)?.focus();
  };
  // A recipe in one part needs no group name: the field appears with a second group, or when one is named.
  const grouped = sections.length > 1 || sections.some((s: SectionDraft<T>) => s.name !== '');
  const rename = (key: string, name: string): void =>
    onChange(sections.map((s: SectionDraft<T>) => (s.key === key ? { ...s, name } : s)));
  return (
    <div className="flex flex-col gap-6">
      {sections.map((section: SectionDraft<T>, si: number) => (
        <div key={section.key} className="flex flex-col gap-4">
          {grouped ? (
            <TextField
              label={t('recipes.editor.group.name', { n: si + 1 })}
              hint={si === 0 ? t('recipes.editor.group.hint') : undefined}
              value={section.name}
              maxLength={RECIPE_LIMITS.name}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => rename(section.key, e.currentTarget.value)}
            />
          ) : null}
          <ol className="flex flex-col gap-3">
            {section.items.map((item: T, ii: number) => {
              const n = (starts[si] ?? 1) + ii;
              return (
                <li key={item.id} className="flex items-start gap-2 rounded-xl border bg-card p-2 sm:gap-3 sm:p-3">
                  <span
                    aria-hidden
                    className="mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted font-heading tabular-nums"
                  >
                    {n}
                  </span>
                  <div className="min-w-0 flex-1">{renderItem(item, n)}</div>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      {/* Remove hands focus to the next line's trigger by this id. */}
                      <Button
                        type="button"
                        variant="ghost"
                        id={`${item.id}-more`}
                        className="size-11 shrink-0"
                        aria-label={t(`${copy}.more`, { n })}
                      >
                        <IconDots aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {menuItems?.(item, n)}
                      <DropdownMenuItem onSelect={() => onChange(moveItem(sections, item.id, -1))}>
                        <IconArrowUp aria-hidden />
                        {t(`${copy}.moveUp`, { n })}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onChange(moveItem(sections, item.id, 1))}>
                        <IconArrowDown aria-hidden />
                        {t(`${copy}.moveDown`, { n })}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => remove(section, ii)}>
                        <IconTrash aria-hidden />
                        {t(`${copy}.remove`, { n })}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4"
              id={`${section.key}-add`}
              onClick={() => onChange(addItem(sections, section.key, newItem()))}
            >
              <IconPlus aria-hidden />
              {t(`${copy}.add`)}
            </Button>
            {groupActions?.(section)}
            {sections.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-4"
                onClick={() => onChange(sections.filter((s: SectionDraft<T>) => s.key !== section.key))}
              >
                <IconTrash aria-hidden />
                {t('recipes.editor.group.remove', { n: si + 1 })}
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          onClick={() => onChange([...sections, newSection(newItem())])}
        >
          <IconPlus aria-hidden />
          {t('recipes.editor.group.add')}
        </Button>
      </div>
    </div>
  );
}
