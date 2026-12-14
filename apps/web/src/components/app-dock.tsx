import { IconBook2, IconCalendarWeek, IconCompass, IconPlus, IconShoppingCart } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import Dock, { type DockItem } from '@/components/smoothui/dock';

/** The signed-in app's navigation: a dock floating at the bottom centre, above the safe-area inset. */
export function AppDock(): ReactElement {
  const { t } = useTranslation();
  const items: DockItem[] = [
    {
      id: 'library',
      label: t('nav.library'),
      icon: <IconBook2 aria-hidden />,
      to: '/recipes',
      also: ['/collections', '/settings/organisation', '/offline'],
    },
    { id: 'explore', label: t('nav.explore'), icon: <IconCompass aria-hidden />, to: '/' },
    { id: 'new', label: t('nav.new'), icon: <IconPlus aria-hidden />, to: '/recipes/new', primary: true },
    {
      id: 'shopping',
      label: t('nav.shopping'),
      icon: <IconShoppingCart aria-hidden />,
      to: '/shopping',
      also: ['/shopping'],
    },
    { id: 'planner', label: t('nav.planner'), icon: <IconCalendarWeek aria-hidden />, to: '/planner' },
  ];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center">
      <Dock items={items} label={t('nav.dock')} />
    </div>
  );
}
