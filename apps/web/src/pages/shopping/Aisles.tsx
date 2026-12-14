import { AISLES, type Aisle, aisleOf } from '@tanoor/core/shopping';
import { type ReactElement, type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingItem } from '@/hooks';

const box = 'flex flex-col divide-y rounded-xl border';

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-medium text-muted-foreground">
        {title}
      </h2>
      <ul className={box}>{children}</ul>
    </section>
  );
}

/** The items under the part of the shop they are likely in; one plain list when they are all in one. */
export function Aisles({
  items,
  children,
}: {
  readonly items: readonly ShoppingItem[];
  readonly children: (item: ShoppingItem) => ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const titles: Record<Aisle, string> = {
    produce: t('shopping.aisles.produce'),
    bakery: t('shopping.aisles.bakery'),
    dairy: t('shopping.aisles.dairy'),
    meat: t('shopping.aisles.meat'),
    frozen: t('shopping.aisles.frozen'),
    cupboard: t('shopping.aisles.cupboard'),
    other: t('shopping.aisles.other'),
  };
  const groups = AISLES.map((aisle) => ({ aisle, rows: items.filter((i) => aisleOf(i.name) === aisle) })).filter(
    (g) => g.rows.length,
  );
  if (groups.length < 2) return <ul className={box}>{items.map(children)}</ul>;
  return (
    <>
      {groups.map((g) => (
        <Group key={g.aisle} title={titles[g.aisle]}>
          {g.rows.map(children)}
        </Group>
      ))}
    </>
  );
}
