import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { getPalettePreference, setPaletteFamily } from '@/lib/palette';
import { cn } from '@/lib/utils';
import { FAMILIES, type Family, type FamilyId, isFamilyId } from '@/services/palettes';

/** One palette's colours, light half then dark half. Decorative: the name says which palette it is. */
function Swatches({ family }: { readonly family: Family }): ReactElement {
  return (
    <div aria-hidden="true" className="flex h-10 overflow-hidden rounded-md border">
      {[...family.swatches.light, ...family.swatches.dark].map((hex: string, i: number) => (
        // Inline colours: each swatch shows another palette's colour, which no token of the current one holds.
        <span key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
      ))}
    </div>
  );
}

/** Choose the colour palette family for this browser. It applies at once; light or dark stays as chosen. */
export function PalettePicker(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [family, setFamily] = useState((): FamilyId => getPalettePreference().family);
  const choose = (value: string): void => {
    if (!isFamilyId(value)) return;
    setPaletteFamily(value);
    setFamily(value);
  };
  return (
    <RadioGroup
      aria-labelledby={`${id}-label`}
      value={family}
      onValueChange={choose}
      className="grid gap-3 sm:grid-cols-2"
    >
      <span id={`${id}-label`} className="sr-only">
        {t('preferences.colours.title')}
      </span>
      {FAMILIES.map((f: Family) => (
        <div
          key={f.id}
          className={cn(
            'relative flex flex-col gap-3 rounded-lg border-2 bg-card p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring',
            family === f.id ? 'border-ring' : 'border-input',
          )}
        >
          <Swatches family={f} />
          <div className="flex items-start gap-3">
            <RadioGroupItem
              id={`${id}-${f.id}`}
              value={f.id}
              aria-describedby={`${id}-${f.id}-body`}
              className="relative z-10 mt-1"
            />
            <div className="flex flex-col gap-1">
              {/* The label stretches over the whole card, so the card is one big tap target. */}
              <Label htmlFor={`${id}-${f.id}`} className="font-heading text-base after:absolute after:inset-0">
                {t(`preferences.colours.families.${f.id}.name`)}
              </Label>
              <p id={`${id}-${f.id}-body`} className="text-small text-muted-foreground">
                {t(`preferences.colours.families.${f.id}.body`)}
              </p>
            </div>
          </div>
        </div>
      ))}
    </RadioGroup>
  );
}
