import { Link, type LinkProps } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useExpiringPantry } from '@/hooks';
import { todayIso } from '@/services';

type Section = 'library' | 'shopping' | 'preferences' | 'admin';
type Tab = readonly [to: NonNullable<LinkProps['to']>, key: string];

const SECTIONS: Readonly<Record<Section, readonly Tab[]>> = {
  library: [
    ['/recipes', 'recipes'],
    ['/collections', 'collections'],
    ['/settings/organisation', 'labels'],
    ['/offline', 'offline'],
  ],
  shopping: [
    ['/shopping', 'lists'],
    ['/shopping/pantry', 'pantry'],
  ],
  preferences: [
    ['/settings/profile', 'profile'],
    ['/settings/preferences', 'appearance'],
    ['/settings/food', 'food'],
    ['/settings/calendar', 'calendar'],
    ['/settings/data', 'data'],
  ],
  admin: [
    ['/admin/instance', 'general'],
    ['/admin/people', 'people'],
    ['/admin/backup', 'backup'],
    ['/admin/moderation', 'moderation'],
  ],
};

/** How many pantry items need using up; nothing is drawn for none, or while it can't be read. */
function PantryCount(): ReactElement | null {
  const { t } = useTranslation();
  const count = useExpiringPantry(todayIso()).data?.items.length ?? 0;
  if (count === 0) return null;
  return (
    <>
      <span aria-hidden className="ms-1.5 rounded-full bg-primary px-1.5 text-small text-primary-foreground">
        {count}
      </span>
      <span className="sr-only">{t(`shopping.pantry.expiring.badge${count === 1 ? 'One' : 'Other'}`, { count })}</span>
    </>
  );
}

/** The screens that share one parent, as links styled like tabs: each keeps its own address. */
export function SectionTabs({ section }: { readonly section: Section }): ReactElement {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t(`sections.${section}`)}
      // One width on every tab: the library's grid page is wider than its reading pages.
      className="flex w-full max-w-2xl gap-1 overflow-x-auto border-b"
    >
      {SECTIONS[section].map(([to, key]: Tab) => (
        <Link
          key={to}
          to={to}
          // The library's filters live in the address, so they don't count.
          activeOptions={{ exact: true, includeSearch: false }}
          className="inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-2 sm:px-3 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
        >
          {t(`sections.${key}`)}
          {key === 'pantry' ? <PantryCount /> : null}
        </Link>
      ))}
    </nav>
  );
}
