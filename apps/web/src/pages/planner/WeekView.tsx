import { IconPencil, IconPlus } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { Meal } from '@/hooks';
import { cn } from '@/lib';
import { formatDay } from '@/services';

const fullDay = (date: string): string => formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' });

function MealRow({
  meal,
  disabled,
  onEdit,
}: {
  readonly meal: Meal;
  readonly disabled: boolean;
  readonly onEdit: (meal: Meal) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <li className="flex items-start gap-1 lg:flex-col lg:gap-0">
      <div className="min-w-0 flex-1 py-1 lg:w-full lg:flex-none">
        <p className="text-small text-muted-foreground tabular-nums">
          {t(`planner.slots.${meal.mealSlot}`)} · {meal.startTime}
        </p>
        <p className="font-medium break-words">
          {meal.workFeatured ? (
            <Link
              to="/recipes/$recipeId"
              params={{ recipeId: meal.workFeatured.id }}
              className="rounded-sm underline decoration-ring underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              {meal.name}
            </Link>
          ) : (
            meal.name
          )}
        </p>
        {meal.household ? <p className="text-small text-muted-foreground break-words">{meal.household.name}</p> : null}
        {meal.description ? (
          <p className="line-clamp-2 text-small text-muted-foreground break-words">{meal.description}</p>
        ) : null}
      </div>
      {meal.canEdit ? (
        <Button
          type="button"
          variant="ghost"
          className="size-11 shrink-0"
          disabled={disabled}
          aria-label={t('planner.editNamed', { name: meal.name })}
          onClick={(): void => onEdit(meal)}
        >
          <IconPencil aria-hidden />
        </Button>
      ) : null}
    </li>
  );
}

/** Seven days: a list on a phone, seven columns on a wide screen. */
export function WeekView({
  days,
  today,
  meals,
  disabled,
  onAdd,
  onEdit,
}: {
  readonly days: readonly string[];
  readonly today: string;
  readonly meals: readonly Meal[];
  readonly disabled: boolean;
  readonly onAdd: (date: string) => void;
  readonly onEdit: (meal: Meal) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <ol className="grid grid-cols-1 divide-y overflow-hidden rounded-xl border lg:grid-cols-7 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
      {days.map((date: string) => (
        <li
          key={date}
          className={cn('flex min-w-0 flex-col gap-2 p-3 lg:min-h-64 lg:p-2', date === today && 'bg-muted')}
        >
          <div className="flex items-center justify-between gap-1">
            <h3
              className="text-group"
              aria-label={date === today ? t('planner.todayIs', { day: fullDay(date) }) : fullDay(date)}
            >
              {formatDay(date, { weekday: 'short', day: 'numeric' })}
              {date === today ? (
                <span className="font-normal text-muted-foreground lg:block">
                  <span className="lg:hidden"> · </span>
                  {t('planner.today')}
                </span>
              ) : null}
            </h3>
            <Button
              type="button"
              variant="ghost"
              className="size-11 shrink-0"
              disabled={disabled}
              aria-label={t('planner.addOn', { day: fullDay(date) })}
              onClick={(): void => onAdd(date)}
            >
              <IconPlus aria-hidden />
            </Button>
          </div>
          <ul className="flex flex-col gap-2 empty:hidden">
            {meals
              .filter((m: Meal) => m.startDate === date)
              .map((m: Meal) => (
                <MealRow key={m.id} meal={m} disabled={disabled} onEdit={onEdit} />
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
