// Adding and changing a planned meal. One form for the planner and the recipe page.
import { IconTrash, IconX } from '@tabler/icons-react';
import { parseQuantity } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type FormEvent, type ReactElement, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components/form-error';
import { PillChoice } from '@/components/pill-choice';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  type Household,
  type Meal,
  type MealPatch,
  type MealSettings,
  type MealSlot,
  type MealSlotSetting,
  pagesItems,
  type RecipeSummary,
  useAddMeal,
  useChangeMeal,
  useHouseholds,
  useMealSettings,
  useOnline,
  useRecipes,
  useRemoveMeal,
} from '@/hooks';

/** What the sheet is open on: a meal to change, or a day to add one to (with a recipe already chosen). */
export type MealDraft =
  | { readonly meal: Meal }
  | { readonly meal?: undefined; readonly date: string; readonly recipe?: { id: string; name: string } };

const MINE = 'mine';
const SEARCH_DELAY_MS = 300;

/** The cook's own recipes matching what is typed, once they pause. */
function Suggestions({
  typed,
  onPick,
}: {
  readonly typed: string;
  readonly onPick: (recipe: RecipeSummary) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const found = useRecipes(q ? { q } : {});
  const items = q ? pagesItems(found.data).slice(0, 5) : [];
  if (!items.length) return null;
  return (
    <ul aria-label={t('planner.meal.suggestions')} className="flex flex-col divide-y rounded-lg border">
      {items.map((r: RecipeSummary) => (
        <li key={r.id}>
          <button
            type="button"
            className="min-h-11 w-full px-3 py-2 text-start break-words outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
            onClick={(): void => onPick(r)}
          >
            {r.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

function MealForm({
  draft,
  settings,
  households,
  onDone,
}: {
  readonly draft: MealDraft;
  readonly settings: MealSettings;
  readonly households: readonly Household[];
  readonly onDone: (saved?: Meal) => void;
}): ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  const add = useAddMeal();
  const change = useChangeMeal();
  const remove = useRemoveMeal();
  // As it was when the sheet opened: a refetch underneath must not turn a stale save into a silent overwrite.
  const [meal] = useState(draft.meal);
  const writable = households.filter((h: Household) => h.roleName !== 'viewer');
  const slotSetting = (slot: MealSlot): MealSlotSetting | undefined =>
    settings.slots.find((s: MealSlotSetting) => s.slot === slot);
  const offered = settings.slots.filter((s: MealSlotSetting) => s.shown || s.slot === meal?.mealSlot);

  const startRecipe = draft.meal ? (draft.meal.workFeatured ?? undefined) : draft.recipe;
  const [target, setTarget] = useState<string>(
    (meal ? meal.household?.id : writable.find((h: Household) => h.id === settings.defaultHouseholdId)?.id) ?? MINE,
  );
  const [date, setDate] = useState(draft.meal ? draft.meal.startDate : draft.date);
  const [slot, setSlot] = useState<MealSlot>(
    meal?.mealSlot ?? (offered.find((s: MealSlotSetting) => s.slot === 'dinner') ?? offered[0])?.slot ?? 'dinner',
  );
  // Null follows the slot's time.
  const [time, setTime] = useState<string | null>(meal?.startTime ?? null);
  const [recipe, setRecipe] = useState<{ id: string; name: string } | undefined>(startRecipe);
  // The link stays untouched unless the cook changes it: the meal may hold a recipe they can't see.
  const [recipeChanged, setRecipeChanged] = useState(!meal && Boolean(startRecipe));
  const [name, setName] = useState(meal?.name ?? startRecipe?.name ?? '');
  const [servings, setServings] = useState(meal?.recipeYield ? String(meal.recipeYield) : '');
  const [notes, setNotes] = useState(meal?.description ?? '');
  const [errors, setErrors] = useState<{ name?: string; date?: string; servings?: string }>({});
  const notesId = useId();
  const planId = useId();
  const shownTime = time ?? slotSetting(slot)?.time ?? '';

  const pick = (r: RecipeSummary): void => {
    setRecipe({ id: r.id, name: r.name });
    setRecipeChanged(true);
    setName(r.name);
  };
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const amount = servings.trim() ? (parseQuantity(servings)?.value ?? null) : null;
    const next = {
      ...(name.trim() ? {} : { name: t('planner.meal.nameRequired') }),
      ...(date ? {} : { date: t('planner.meal.dateRequired') }),
      ...(servings.trim() && !amount ? { servings: t('planner.meal.servingsError') } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length) return;
    const fields = {
      startDate: date,
      mealSlot: slot,
      startTime: shownTime,
      name: name.trim(),
      recipeYield: amount,
      description: notes.trim() || null,
    };
    const householdId = target === MINE ? null : target;
    if (!meal) {
      add.mutate({ ...fields, householdId, recipeId: recipe?.id ?? null }, { onSuccess: onDone });
      return;
    }
    const patch: MealPatch = {
      version: meal.version,
      ...fields,
      ...(householdId !== (meal.household?.id ?? null) ? { householdId } : {}),
      ...(recipeChanged ? { recipeId: recipe?.id ?? null } : {}),
    };
    change.mutate({ id: meal.id, patch }, { onSuccess: onDone });
  };
  const failed = add.error ?? change.error ?? remove.error;
  const busy = add.isPending || change.isPending || remove.isPending;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-4 pb-6" noValidate>
      {writable.length ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={planId}>{t('planner.meal.plan')}</Label>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger id={planId} className="min-h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MINE}>{t('planner.mine')}</SelectItem>
              {writable.map((h: Household) => (
                <SelectItem key={h.id} value={h.id}>
                  {h.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <TextField
        label={t('planner.meal.name')}
        hint={t('planner.meal.nameHint')}
        value={name}
        maxLength={200}
        autoComplete="off"
        error={errors.name}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
      />
      {recipe ? (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-muted py-1 ps-3 pe-1">
          <p className="min-w-0 break-words">
            {recipe.id === meal?.workFeatured?.id ? (
              <Link
                to="/recipes/$recipeId"
                params={{ recipeId: recipe.id }}
                className="rounded-sm underline decoration-ring underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {t('planner.meal.linked', { name: recipe.name })}
              </Link>
            ) : (
              t('planner.meal.linked', { name: recipe.name })
            )}
          </p>
          <Button
            type="button"
            variant="ghost"
            className="size-11 shrink-0"
            aria-label={t('planner.meal.unlink')}
            onClick={(): void => {
              setRecipe(undefined);
              setRecipeChanged(true);
            }}
          >
            <IconX aria-hidden />
          </Button>
        </div>
      ) : (
        <Suggestions typed={name === meal?.name ? '' : name} onPick={pick} />
      )}
      <TextField
        type="date"
        label={t('planner.meal.date')}
        value={date}
        error={errors.date}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setDate(e.target.value)}
      />
      <PillChoice
        legend={t('planner.meal.slot')}
        value={slot}
        options={offered.map((s: MealSlotSetting) => [s.slot, t(`planner.slots.${s.slot}`)] as const)}
        onChange={(next: MealSlot): void => {
          setSlot(next);
          setTime(null);
        }}
      />
      <TextField
        type="time"
        label={t('planner.meal.time')}
        value={shownTime}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setTime(e.target.value || null)}
      />
      <TextField
        label={t('planner.meal.servings')}
        inputMode="decimal"
        value={servings}
        error={errors.servings}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setServings(e.target.value)}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={notesId}>{t('planner.meal.notes')}</Label>
        <Textarea
          id={notesId}
          value={notes}
          maxLength={1000}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setNotes(e.target.value)}
        />
      </div>
      <FormError
        message={failed ? t(failed.status === 409 ? 'planner.meal.stale' : 'planner.meal.saveError') : undefined}
      />
      {online ? null : <p className="text-small text-muted-foreground">{t('planner.offline')}</p>}
      <Button type="submit" className="h-11 self-start px-5" disabled={!online || busy}>
        {meal ? t('planner.meal.save') : t('planner.meal.add')}
      </Button>
      {meal ? (
        <Button
          type="button"
          variant="destructive"
          className="h-11 self-start px-5"
          disabled={!online || busy}
          onClick={(): void => remove.mutate(meal, { onSuccess: () => onDone() })}
        >
          <IconTrash aria-hidden />
          {t('planner.meal.remove')}
        </Button>
      ) : null}
    </form>
  );
}

/** Open while `draft` is set. */
export function MealSheet({
  draft,
  onDone,
  onCloseAutoFocus,
}: {
  readonly draft: MealDraft | undefined;
  /** Closed; `saved` is set after an add or a change. */
  readonly onDone: (saved?: Meal) => void;
  readonly onCloseAutoFocus?: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={draft !== undefined} onOpenChange={(open: boolean): void => void (open || onDone())}>
      <SheetContent
        side={side}
        closeLabel={t('planner.close')}
        className="overflow-y-auto"
        {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-section">
            {draft?.meal ? t('planner.meal.editTitle') : t('planner.meal.addTitle')}
          </SheetTitle>
          <SheetDescription>{t('planner.meal.intro')}</SheetDescription>
        </SheetHeader>
        {draft ? <Loaded draft={draft} onDone={onDone} /> : null}
      </SheetContent>
    </Sheet>
  );
}

/** The form starts from your settings and households, so it waits for both. */
function Loaded({
  draft,
  onDone,
}: {
  readonly draft: MealDraft;
  readonly onDone: (saved?: Meal) => void;
}): ReactElement {
  const { t } = useTranslation();
  const settings = useMealSettings();
  const households = useHouseholds();
  if (settings.data && households.data) {
    return <MealForm draft={draft} settings={settings.data} households={households.data} onDone={onDone} />;
  }
  return (
    <p role="status" className="px-4 text-muted-foreground">
      {settings.isError || households.isError ? t('planner.loadError') : t('planner.loading')}
    </p>
  );
}
