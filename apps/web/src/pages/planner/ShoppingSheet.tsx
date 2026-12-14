// From the plan to a shopping list: pick the days, then see what was made and what was left off.
import { IconShoppingCart } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components/form-error';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { type Household, type ShoppingFromPlan, useHouseholds, useOnline, useShoppingFromPlan } from '@/hooks';
import { formatDay, rangeLabel, todayIso } from '@/services/meal-plan';
import { amountText, expiryState } from '@/services/shopping';

const ALL = 'all';
const MINE = 'mine';
type Range = { readonly from: string; readonly to: string };
type Line = ShoppingFromPlan['optional'][number];

function LeftOff({ title, rows }: { readonly title: string; readonly rows: readonly string[] }): ReactElement | null {
  const id = useId();
  if (!rows.length) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3 id={id} className="font-medium">
        {title}
      </h3>
      <ul className="flex flex-col divide-y text-muted-foreground">
        {rows.map((row: string, n: number) => (
          <li key={n} className="py-1.5 break-words">
            {row}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Result({ made, onClose }: { readonly made: ShoppingFromPlan; readonly onClose: () => void }): ReactElement {
  const { t } = useTranslation();
  const heading = useRef<HTMLParagraphElement>(null);
  // The form and its button are gone: put focus on what happened.
  useEffect(() => heading.current?.focus(), []);
  const written = (l: Line): string => [amountText(l), l.name].filter(Boolean).join(' ');
  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <p ref={heading} tabIndex={-1} className="font-medium outline-none">
        {made.listId ? t('planner.shop.made', { count: made.itemCount }) : t('planner.shop.nothing')}
      </p>
      <LeftOff
        title={t('planner.shop.onHand')}
        rows={made.onHand.map((l) =>
          expiryState(l.expires, todayIso()) === 'expired'
            ? t('planner.shop.expired', { item: written(l) })
            : written(l),
        )}
      />
      <LeftOff title={t('planner.shop.optional')} rows={made.optional.map(written)} />
      <LeftOff
        title={t('planner.shop.withoutIngredients')}
        rows={made.withoutIngredients.map((m) =>
          t('planner.shop.meal', {
            name: m.name,
            date: formatDay(m.startDate, { weekday: 'short', day: 'numeric', month: 'short' }),
          }),
        )}
      />
      {made.listId ? (
        <Button asChild className="h-11 self-start px-5">
          <Link to="/shopping/$listId" params={{ listId: made.listId }}>
            {t('planner.shop.open')}
          </Link>
        </Button>
      ) : (
        <Button type="button" variant="outline" className="h-11 self-start px-5" onClick={onClose}>
          {t('planner.close')}
        </Button>
      )}
    </div>
  );
}

function ShoppingForm({ range, onClose }: { readonly range: Range; readonly onClose: () => void }): ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  const households = useHouseholds();
  const make = useShoppingFromPlan();
  const planId = useId();
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  // Follows the days until the cook types their own.
  const [typed, setTyped] = useState<string | null>(null);
  const [plan, setPlan] = useState(ALL);
  const [errors, setErrors] = useState<{ name?: string; from?: string; to?: string }>({});
  const suggested = from && to && from <= to ? t('planner.shop.name', { range: rangeLabel(from, to) }) : '';
  const name = typed ?? suggested;

  if (make.data) return <Result made={make.data} onClose={onClose} />;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const next = {
      ...(name.trim() ? {} : { name: t('planner.shop.nameRequired') }),
      ...(from ? {} : { from: t('planner.meal.dateRequired') }),
      ...(to ? {} : { to: t('planner.meal.dateRequired') }),
      ...(from && to && to < from ? { to: t('planner.shop.order') } : {}),
      // 62 days, as the API allows.
      ...(from && to && Date.parse(to) - Date.parse(from) >= 62 * 86_400_000 ? { to: t('planner.shop.tooLong') } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length) return;
    make.mutate({
      name: name.trim(),
      from,
      to,
      ...(plan === ALL ? {} : { householdId: plan === MINE ? null : plan }),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6" noValidate>
      <TextField
        type="date"
        label={t('planner.shop.from')}
        value={from}
        error={errors.from}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setFrom(e.target.value)}
      />
      <TextField
        type="date"
        label={t('planner.shop.to')}
        value={to}
        error={errors.to}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setTo(e.target.value)}
      />
      {households.data?.length ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={planId}>{t('planner.shop.plan')}</Label>
          <Select value={plan} onValueChange={setPlan}>
            <SelectTrigger id={planId} className="min-h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t('planner.shop.allPlans')}</SelectItem>
              <SelectItem value={MINE}>{t('planner.mine')}</SelectItem>
              {households.data.map((h: Household) => (
                <SelectItem key={h.id} value={h.id}>
                  {h.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <TextField
        label={t('shopping.lists.nameLabel')}
        value={name}
        maxLength={80}
        autoComplete="off"
        error={errors.name}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setTyped(e.target.value)}
      />
      <FormError message={make.isError ? t('planner.shop.error') : undefined} />
      {online ? null : <p className="text-small text-muted-foreground">{t('planner.offline')}</p>}
      <Button type="submit" className="h-11 self-start px-5" disabled={!online || make.isPending}>
        <IconShoppingCart aria-hidden />
        {make.isPending ? t('planner.shop.making') : t('planner.shop.make')}
      </Button>
    </form>
  );
}

/** Open while `range` is set. */
export function ShoppingSheet({
  range,
  onClose,
  onCloseAutoFocus,
}: {
  readonly range: Range | undefined;
  readonly onClose: () => void;
  readonly onCloseAutoFocus: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={range !== undefined} onOpenChange={(open: boolean): void => void (open || onClose())}>
      <SheetContent
        side={side}
        closeLabel={t('planner.close')}
        className="overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('planner.shop.title')}</SheetTitle>
          <SheetDescription>{t('planner.shop.intro')}</SheetDescription>
        </SheetHeader>
        {range ? <ShoppingForm range={range} onClose={onClose} /> : null}
      </SheetContent>
    </Sheet>
  );
}
