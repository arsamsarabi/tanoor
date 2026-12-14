import {
  IconCalendarShare,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconPlus,
  IconShoppingCart,
} from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Page } from '@/components';
import { type MealDraft, MealSheet } from '@/components/meal-sheet';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Meal, useMeals, useOnline } from '@/hooks';
import type { PlannerSearch } from '@/schemas';
import { addDays, addMonths, formatDay, monthDays, rangeLabel, todayIso, weekDays } from '@/services';
import { MealTimesSheet } from './MealTimesSheet';
import { MonthView } from './MonthView';
import { ShoppingSheet } from './ShoppingSheet';
import { WeekView } from './WeekView';

/** Your meals and your households', by week or month. */
export function PlannerPage({ view, date }: PlannerSearch): ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  const today = todayIso();
  const anchor = date ?? today;
  const month = view === 'month';
  const days = month ? monthDays(anchor) : weekDays(anchor);
  const first = days[0] as string;
  const last = days.at(-1) as string;
  const meals = useMeals(first, last);
  const [draft, setDraft] = useState<MealDraft>();
  const [times, setTimes] = useState(false);
  const [shop, setShop] = useState<{ from: string; to: string }>();
  // What is left of the week or month shown; all of it once it has passed.
  const shopFor = (): { from: string; to: string } => {
    const start = month ? addMonths(anchor, 0) : first;
    const to = month ? addDays(addMonths(anchor, 1), -1) : last;
    return { from: today > start && today <= to ? today : start, to };
  };
  // Sheets are opened from many buttons; focus goes back to the one used.
  const opener = useRef<HTMLElement | null>(null);
  const remember = (): void => {
    opener.current = document.activeElement as HTMLElement | null;
  };
  const refocus = (e: Event): void => {
    e.preventDefault();
    // A removed meal takes its button with it.
    const to = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>('[data-page-title]');
    to?.focus();
  };
  const addOn = (day: string): void => {
    remember();
    setDraft({ date: day });
  };
  const edit = (meal: Meal): void => {
    remember();
    setDraft({ meal });
  };
  const step = (by: number): PlannerSearch => ({
    ...(month ? { view: 'month' as const } : {}),
    date: month ? addMonths(anchor, by) : addDays(anchor, 7 * by),
  });
  const tabs = [
    { key: 'week', search: date ? { date } : {}, current: !month },
    { key: 'month', search: { view: 'month' as const, ...(date ? { date } : {}) }, current: month },
  ] as const;

  return (
    <Page title={t('planner.title')} width="grid">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          className="h-11 px-5"
          disabled={!online}
          onClick={(): void => addOn(days.includes(today) ? today : month ? addMonths(anchor, 0) : first)}
        >
          <IconPlus aria-hidden />
          {t('planner.add')}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          onClick={(): void => {
            remember();
            setTimes(true);
          }}
        >
          <IconClock aria-hidden />
          {t('planner.times.title')}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={!online}
          onClick={(): void => {
            remember();
            setShop(shopFor());
          }}
        >
          <IconShoppingCart aria-hidden />
          {t('planner.shop.title')}
        </Button>
        <Button asChild variant="ghost" className="h-11 px-4">
          <Link to="/settings/calendar">
            <IconCalendarShare aria-hidden />
            {t('calendarConnect.fromPlanner')}
          </Link>
        </Button>
        <nav aria-label={t('planner.views')} className="flex gap-1 sm:ms-auto">
          {tabs.map((tab) => (
            <Button key={tab.key} asChild variant={tab.current ? 'secondary' : 'ghost'} className="h-11 px-4">
              <Link to="/planner" search={tab.search} aria-current={tab.current ? 'page' : undefined}>
                {t(`planner.${tab.key}`)}
              </Link>
            </Button>
          ))}
        </nav>
      </div>
      {online ? null : <p className="text-small text-muted-foreground">{t('planner.offline')}</p>}
      <div className="flex flex-wrap items-center gap-1">
        <h2 aria-live="polite" className="me-auto w-full font-heading text-section sm:w-auto">
          {month ? formatDay(anchor, { month: 'long', year: 'numeric' }) : rangeLabel(first, last)}
        </h2>
        <Button asChild variant="outline" className="size-11">
          <Link to="/planner" search={step(-1)} aria-label={t(month ? 'planner.prevMonth' : 'planner.prevWeek')}>
            <IconChevronLeft aria-hidden className="rtl:rotate-180" />
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 px-4">
          <Link to="/planner" search={month ? { view: 'month' as const } : {}}>
            {t('planner.today')}
          </Link>
        </Button>
        <Button asChild variant="outline" className="size-11">
          <Link to="/planner" search={step(1)} aria-label={t(month ? 'planner.nextMonth' : 'planner.nextWeek')}>
            <IconChevronRight aria-hidden className="rtl:rotate-180" />
          </Link>
        </Button>
      </div>
      {meals.data ? (
        <>
          {meals.data.length ? null : (
            <p className="text-muted-foreground">{t(month ? 'planner.emptyMonth' : 'planner.emptyWeek')}</p>
          )}
          {month ? (
            <MonthView days={days} month={anchor.slice(0, 7)} today={today} meals={meals.data} />
          ) : (
            <WeekView days={days} today={today} meals={meals.data} disabled={!online} onAdd={addOn} onEdit={edit} />
          )}
        </>
      ) : meals.isError ? (
        <LoadError message={t('planner.loadError')} onRetry={() => void meals.refetch()} />
      ) : online ? (
        <ContentSkeleton>
          {[1, 2, 3].map((n: number) => (
            <SkeletonBlock key={n} className="h-20 w-full" />
          ))}
        </ContentSkeleton>
      ) : (
        <p className="text-muted-foreground">{t('planner.notSaved')}</p>
      )}
      <MealSheet draft={draft} onDone={(): void => setDraft(undefined)} onCloseAutoFocus={refocus} />
      <ShoppingSheet range={shop} onClose={(): void => setShop(undefined)} onCloseAutoFocus={refocus} />
      <MealTimesSheet open={times} onClose={(): void => setTimes(false)} onCloseAutoFocus={refocus} />
    </Page>
  );
}
