import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, ReactElement, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { addItem, firstNumbers, moveItem, newSection, removeItem, type SectionDraft } from '@/services';

type Sections<T> = readonly SectionDraft<T>[];

interface Props<T extends { id: string }> {
  readonly sections: Sections<T>;
  readonly onChange: (sections: Sections<T>) => void;
  readonly newItem: () => T;
  /** i18n key prefix with `item`, `add`, `moveUp`, `moveDown` and `remove` (each takes `{{n}}` but `add`). */
  readonly copy: 'recipes.editor.ingredients' | 'recipes.editor.steps';
  readonly renderItem: (item: T, n: number) => ReactNode;
}

/** Grouped, reorderable lines (ingredients or steps). Lines are numbered across groups; Move buttons stay within a group. */
export function SectionsEditor<T extends { id: string }>({
  sections,
  onChange,
  newItem,
  copy,
  renderItem,
}: Props<T>): ReactElement {
  const { t } = useTranslation();
  const starts = firstNumbers(sections.map((s: SectionDraft<T>) => s.items.length));
  // The removed line took focus with it: give it to the next line's legend, else to the group's Add button.
  const remove = (section: SectionDraft<T>, index: number): void => {
    const next = section.items[index + 1];
    flushSync((): void => onChange(removeItem(sections, section.items[index]?.id ?? '')));
    document.getElementById(next ? `${next.id}-legend` : `${section.key}-add`)?.focus();
  };
  const rename = (key: string, name: string): void =>
    onChange(sections.map((s: SectionDraft<T>) => (s.key === key ? { ...s, name } : s)));
  return (
    <div className="flex flex-col gap-6">
      {sections.map((section: SectionDraft<T>, si: number) => (
        <div key={section.key} className="flex flex-col gap-4">
          <TextField
            label={t('recipes.editor.group.name', { n: si + 1 })}
            hint={si === 0 ? t('recipes.editor.group.hint') : undefined}
            value={section.name}
            maxLength={RECIPE_LIMITS.name}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => rename(section.key, e.currentTarget.value)}
          />
          <ol className="flex flex-col gap-4">
            {section.items.map((item: T, ii: number) => {
              const n = (starts[si] ?? 1) + ii;
              return (
                <li key={item.id}>
                  <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
                    <legend
                      id={`${item.id}-legend`}
                      tabIndex={-1}
                      className="rounded-sm px-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      {t(`${copy}.item`, { n })}
                    </legend>
                    {renderItem(item, n)}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.moveUp`, { n })}
                        onClick={() => onChange(moveItem(sections, item.id, -1))}
                      >
                        <IconArrowUp aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.moveDown`, { n })}
                        onClick={() => onChange(moveItem(sections, item.id, 1))}
                      >
                        <IconArrowDown aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.remove`, { n })}
                        onClick={() => remove(section, ii)}
                      >
                        <IconTrash aria-hidden />
                      </Button>
                    </div>
                  </fieldset>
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
