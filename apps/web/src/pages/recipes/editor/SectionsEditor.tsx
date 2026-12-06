import { RECIPE_LIMITS } from '@tanoor/core/recipes';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { ChangeEvent, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { addItem, moveItem, newSection, removeItem, type SectionDraft } from '@/services';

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
  const starts = sections.map((_: SectionDraft<T>, i: number): number =>
    sections.slice(0, i).reduce((sum: number, s: SectionDraft<T>): number => sum + s.items.length, 0),
  );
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
              const n = (starts[si] ?? 0) + ii + 1;
              return (
                <li key={item.id}>
                  <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
                    <legend className="px-1 text-sm font-medium">{t(`${copy}.item`, { n })}</legend>
                    {renderItem(item, n)}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.moveUp`, { n })}
                        onClick={() => onChange(moveItem(sections, item.id, -1))}
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.moveDown`, { n })}
                        onClick={() => onChange(moveItem(sections, item.id, 1))}
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="size-11"
                        aria-label={t(`${copy}.remove`, { n })}
                        onClick={() => onChange(removeItem(sections, item.id))}
                      >
                        <Trash2 aria-hidden="true" />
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
              onClick={() => onChange(addItem(sections, section.key, newItem()))}
            >
              {t(`${copy}.add`)}
            </Button>
            {sections.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-4"
                onClick={() => onChange(sections.filter((s: SectionDraft<T>) => s.key !== section.key))}
              >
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
          {t('recipes.editor.group.add')}
        </Button>
      </div>
    </div>
  );
}
