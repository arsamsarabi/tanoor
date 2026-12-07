import { IconPlus, IconTrash } from '@tabler/icons-react';
import { RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { type AlternativeDraft, addAlternative, type IngredientDraft } from '@/services';

interface Props {
  readonly item: IngredientDraft;
  readonly n: number;
  readonly onChange: (item: IngredientDraft) => void;
  readonly errorFor: (field: string) => string | undefined;
}

/** Amount, unit, name and preparation: shared by an ingredient and each of its alternatives. */
function LineFields({
  line,
  path,
  of,
  hint,
  onChange,
  errorFor,
}: {
  readonly line: AlternativeDraft;
  readonly path: string;
  /** Which line, for the labels: "ingredient 3" or "ingredient 3, alternative 1". */
  readonly of: string;
  /** Shown on the first line only. */
  readonly hint: boolean;
  readonly onChange: (patch: Partial<AlternativeDraft>) => void;
  readonly errorFor: (field: string) => string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const err = (field: string): string | undefined => {
    const key = errorFor(`${path}.${field}`);
    return key ? t(key) : undefined;
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField
        label={t('recipes.editor.ingredients.amount', { of })}
        hint={hint ? t('recipes.editor.ingredients.amountHint') : undefined}
        value={line.quantity.text}
        maxLength={40}
        error={err('quantity')}
        onChange={(e: ChangeEvent<HTMLInputElement>): void =>
          onChange({ quantity: { ...line.quantity, text: e.currentTarget.value } })
        }
      />
      <TextField
        label={t('recipes.editor.ingredients.unit', { of })}
        value={line.unitText}
        maxLength={RECIPE_LIMITS.name}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => onChange({ unitText: e.currentTarget.value })}
      />
      <TextField
        label={t('recipes.editor.ingredients.name', { of })}
        value={line.name}
        maxLength={RECIPE_LIMITS.name}
        error={err('name')}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => onChange({ name: e.currentTarget.value })}
      />
      <TextField
        label={t('recipes.editor.ingredients.preparation', { of })}
        value={line.preparation}
        maxLength={RECIPE_LIMITS.name}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => onChange({ preparation: e.currentTarget.value })}
      />
    </div>
  );
}

/** One ingredient line with its optional flag and up to five alternatives. */
export function IngredientFields({ item, n, onChange, errorFor }: Props): ReactElement {
  const { t } = useTranslation();
  const path = `recipeIngredient.${item.id}`;
  const setAlternative = (i: number, patch: Partial<AlternativeDraft>): void =>
    onChange({ ...item, alternatives: item.alternatives.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  return (
    <>
      <LineFields
        line={item}
        path={path}
        of={t('recipes.editor.ingredients.of', { n })}
        hint={n === 1}
        errorFor={errorFor}
        onChange={(patch: Partial<AlternativeDraft>): void => onChange({ ...item, ...patch })}
      />
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={`${item.id}-optional`}
          checked={item.optional}
          onCheckedChange={(v: boolean | 'indeterminate'): void => onChange({ ...item, optional: v === true })}
        />
        <Label htmlFor={`${item.id}-optional`}>
          {t('recipes.editor.ingredients.optional', { of: t('recipes.editor.ingredients.of', { n }) })}
        </Label>
      </div>
      {item.alternatives.map((a: AlternativeDraft, i: number) => (
        // Alternatives have no id in the document; their order is their identity.
        <fieldset key={i} className="flex flex-col gap-3 rounded-lg bg-muted p-3">
          <legend className="px-1 text-sm font-medium">
            {t('recipes.editor.ingredients.alternative', { n, m: i + 1 })}
          </legend>
          <LineFields
            line={a}
            of={t('recipes.editor.ingredients.ofAlternative', { n, m: i + 1 })}
            hint={false}
            path={`${path}.alternatives.${i}`}
            errorFor={errorFor}
            onChange={(patch: Partial<AlternativeDraft>): void => setAlternative(i, patch)}
          />
          <div>
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-4"
              onClick={() => onChange({ ...item, alternatives: item.alternatives.filter((_, j) => j !== i) })}
            >
              <IconTrash aria-hidden />
              {t('recipes.editor.ingredients.removeAlternative', { n, m: i + 1 })}
            </Button>
          </div>
        </fieldset>
      ))}
      {item.alternatives.length < RECIPE_LIMITS.alternatives ? (
        <div>
          <Button type="button" variant="ghost" className="h-11 px-4" onClick={() => onChange(addAlternative(item))}>
            <IconPlus aria-hidden />
            {t('recipes.editor.ingredients.addAlternative')}
          </Button>
        </div>
      ) : null}
    </>
  );
}
