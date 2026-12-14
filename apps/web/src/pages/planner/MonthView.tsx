import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Meal } from '@/hooks';
import { cn } from '@/lib';
import { formatDay } from '@/services';

const SHOWN = 3;

/** A month at a glance; each day opens its week. Phones show how many meals, wider screens which. */
export function MonthView({
  days,
  month,
  today,
  meals,
}: {
  readonly days: readonly string[];
  /** `2027-01`: days outside it are quieter. */
  readonly month: string;
  readonly today: string;
  readonly meals: readonly Meal[];
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-xl border">
      <div aria-hidden className="grid grid-cols-7 border-b text-center text-small text-muted-foreground">
        {days.slice(0, 7).map((date: string) => (
          <span key={date} className="py-2">
            {formatDay(date, { weekday: 'short' })}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-px bg-border">
        {days.map((date: string) => {
          const on = meals.filter((m: Meal) => m.startDate === date);
          const day = formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' });
          return (
            <li key={date} className="min-w-0 bg-background">
              <Link
                to="/planner"
                search={{ date }}
                aria-label={t(on.length === 1 ? 'planner.dayMealsOne' : 'planner.dayMealsOther', {
                  day: date === today ? t('planner.todayIs', { day }) : day,
                  count: on.length,
                })}
                className={cn(
                  'flex h-full min-h-14 flex-col items-center gap-1 p-1 outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:min-h-28 md:items-stretch',
                  !date.startsWith(month) && 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex size-7 items-center justify-center self-center rounded-full tabular-nums md:self-start',
                    date === today && 'bg-primary font-semibold text-primary-foreground',
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {on.length ? (
                  <>
                    <span className="rounded-full bg-muted px-2 text-small tabular-nums text-foreground md:hidden">
                      {on.length}
                    </span>
                    <span className="hidden flex-col gap-0.5 text-small md:flex">
                      {on.slice(0, SHOWN).map((m: Meal) => (
                        <span key={m.id} className="truncate">
                          {m.name}
                        </span>
                      ))}
                      {on.length > SHOWN ? (
                        <span className="text-muted-foreground">{t('planner.more', { count: on.length - SHOWN })}</span>
                      ) : null}
                    </span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
