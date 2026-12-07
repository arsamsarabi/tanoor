import { ALLERGENS, type Allergen, RESTRICTED_DIETS, type RestrictedDiet } from '@tanoor/core/recipes';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

function CheckboxGroup<T extends string>({
  legend,
  options,
  id,
  label,
  value,
  onChange,
}: {
  readonly legend: string;
  readonly options: readonly T[];
  readonly id: string;
  readonly label: (option: T) => string;
  readonly value: readonly T[];
  readonly onChange: (value: T[]) => void;
}): ReactElement {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map((o: T) => (
          <div key={o} className="flex min-h-11 items-center gap-3">
            <Checkbox
              id={`${id}-${o}`}
              checked={value.includes(o)}
              onCheckedChange={(v: boolean | 'indeterminate'): void =>
                onChange(
                  v === true ? options.filter((x: T) => x === o || value.includes(x)) : value.filter((x: T) => x !== o),
                )
              }
            />
            <Label htmlFor={`${id}-${o}`}>{label(o)}</Label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

interface Props {
  readonly dietsLegend: string;
  readonly allergensLegend: string;
  readonly diets: readonly RestrictedDiet[];
  readonly allergens: readonly Allergen[];
  readonly onDiets: (v: RestrictedDiet[]) => void;
  readonly onAllergens: (v: Allergen[]) => void;
}

/** Diet and allergen checkboxes under the labels disclaimer (recipe editor, preferences). */
export function LabelFields({
  dietsLegend,
  allergensLegend,
  diets,
  allergens,
  onDiets,
  onAllergens,
}: Props): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-small text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
      <CheckboxGroup
        legend={dietsLegend}
        options={RESTRICTED_DIETS}
        id="diet"
        label={(o: RestrictedDiet): string => t(`recipes.diets.${o}`)}
        value={diets}
        onChange={onDiets}
      />
      <CheckboxGroup
        legend={allergensLegend}
        options={ALLERGENS}
        id="allergen"
        label={(o: Allergen): string => t(`recipes.allergens.${o}`)}
        value={allergens}
        onChange={onAllergens}
      />
    </>
  );
}
