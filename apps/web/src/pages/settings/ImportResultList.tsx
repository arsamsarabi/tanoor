import { Link } from '@tanstack/react-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImportResult } from '@/services';

type Skipped = ImportResult['recipes']['skipped'][number];

interface Item {
  /** Set for a recipe that is in the library, which links to it. */
  readonly id: string | null;
  readonly name: string;
}

const Names = ({ items }: { readonly items: readonly Item[] }): ReactElement => (
  <ul className="flex flex-col wrap-anywhere text-small">
    {items.map((item: Item, i: number) => (
      // Names can repeat, and the list never reorders.
      <li key={`${item.id}-${i}`} className="flex min-h-8 items-center">
        {item.id ? (
          <Link
            to="/recipes/$recipeId"
            params={{ recipeId: item.id }}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {item.name}
          </Link>
        ) : (
          item.name
        )}
      </li>
    ))}
  </ul>
);

function Group({
  title,
  items,
  children,
}: {
  readonly title: string;
  readonly items: readonly Item[];
  readonly children?: ReactNode;
}): ReactElement | null {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-medium">{title}</h3>
      {children}
      <Names items={items} />
    </div>
  );
}

/** Everything the import did and did not do, so nothing is left out silently. */
export function ImportResultList({ result }: { readonly result: ImportResult }): ReactElement {
  const { t } = useTranslation();
  const { recipes, shoppingLists, meals } = result;
  const skippedMeals = (reason: ImportResult['meals']['skipped'][number]['reason']): Item[] =>
    meals.skipped
      .filter((m) => m.reason === reason)
      .map((m) => ({ id: null, name: m.startDate ? `${m.name} (${m.startDate})` : m.name }));
  const skipped = (reason: Skipped['reason']): Skipped[] => recipes.skipped.filter((s) => s.reason === reason);
  const lists = (reason: ImportResult['shoppingLists']['skipped'][number]['reason']): Item[] =>
    shoppingLists.skipped.filter((s) => s.reason === reason).map((s) => ({ id: null, name: s.name }));
  const identical = skipped('identical');
  return (
    <div className="flex flex-col gap-4 border-t pt-4">
      <p role="status" className="font-medium">
        {t('preferences.import.summary', {
          added: recipes.added.length,
          updated: recipes.updated.length,
          skipped: recipes.skipped.length,
        })}
      </p>
      <Group title={t('preferences.import.added')} items={recipes.added} />
      <Group title={t('preferences.import.updated')} items={recipes.updated} />
      <Group title={t('preferences.import.changed')} items={skipped('changed')}>
        <p className="text-small text-muted-foreground">{t('preferences.import.changedHint')}</p>
      </Group>
      <Group title={t('preferences.import.unreadable')} items={skipped('unreadable')} />
      <Group title={t('preferences.import.duplicate')} items={skipped('duplicate')} />
      {identical.length > 0 ? (
        <details>
          <summary className="min-h-11 cursor-pointer rounded-sm py-2.5 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring">
            {t('preferences.import.identical', { count: identical.length })}
          </summary>
          <Names items={identical} />
        </details>
      ) : null}
      <Group
        title={t('preferences.import.listsAdded')}
        items={shoppingLists.added.map((name: string) => ({ id: null, name }))}
      />
      <Group title={t('preferences.import.listsExisting')} items={lists('exists')} />
      <Group title={t('preferences.import.listsLimit')} items={lists('limit')} />
      <Group title={t('preferences.import.listsUnreadable')} items={lists('unreadable')} />
      {(['added', 'alreadyThere', 'namedOnly'] as const).map((key) =>
        meals[key] > 0 ? (
          <p key={key} className="text-small">
            {t(`preferences.import.meals.${key}`, { count: meals[key] })}
          </p>
        ) : null,
      )}
      {(['dayFull', 'planFull', 'duplicate', 'unreadable'] as const).map((reason) => (
        <Group key={reason} title={t(`preferences.import.meals.${reason}`)} items={skippedMeals(reason)} />
      ))}
      {(['photosLeftOut', 'versionsLeftOut', 'labelsLeftOut'] as const).map((key) =>
        result[key] > 0 ? (
          <p key={key} className="text-small">
            {t(`preferences.import.${key}`, { count: result[key] })}
          </p>
        ) : null,
      )}
    </div>
  );
}
