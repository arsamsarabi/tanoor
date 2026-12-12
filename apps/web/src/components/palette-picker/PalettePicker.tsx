import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { currentPalette, setPalette } from '@/lib/palette';
import { cn } from '@/lib/utils';
import { FAMILIES, isPaletteId, PALETTES_BY_SCHEME, type PaletteId, type Scheme } from '@/services/palettes';

const SCHEMES: readonly Scheme[] = ['light', 'dark'];

/** One palette's colours. Decorative: the name says which palette it is. */
function Swatches({ hexes }: { readonly hexes: readonly string[] }): ReactElement {
  return (
    <div aria-hidden="true" className="flex h-10 overflow-hidden rounded-md border">
      {hexes.map((hex: string, i: number) => (
        // Inline colours: each swatch shows another palette's colour, which no token of the current one holds.
        <span key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
      ))}
    </div>
  );
}

/** Choose the colour palette for this browser, from the light ones or the dark ones. It applies at once. */
export function PalettePicker(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [selected, setSelected] = useState((): PaletteId => currentPalette().id);
  const choose = (value: string): void => {
    if (!isPaletteId(value)) return;
    setPalette(value);
    setSelected(value);
  };
  return (
    <RadioGroup aria-label={t('preferences.colours.title')} value={selected} onValueChange={choose} className="gap-6">
      {SCHEMES.map((scheme: Scheme) => (
        <section key={scheme} aria-labelledby={`${id}-${scheme}`} className="flex flex-col gap-3">
          <h3 id={`${id}-${scheme}`} className="font-heading text-lg">
            {t(`preferences.colours.${scheme}`)}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {PALETTES_BY_SCHEME[scheme].map((p) => {
              const family = FAMILIES.find((f) => f.id === p.family);
              return (
                <div
                  key={p.id}
                  className={cn(
                    'relative flex flex-col gap-3 rounded-lg border-2 bg-card p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring',
                    selected === p.id ? 'border-ring' : 'border-input',
                  )}
                >
                  <Swatches hexes={family?.swatches[scheme] ?? []} />
                  <div className="flex items-center gap-3">
                    <RadioGroupItem id={`${id}-${p.id}`} value={p.id} className="relative z-10" />
                    {/* The label stretches over the whole card, so the card is one big tap target. */}
                    <Label htmlFor={`${id}-${p.id}`} className="font-heading text-base after:absolute after:inset-0">
                      {t(`preferences.colours.families.${p.family}.name`)}
                    </Label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </RadioGroup>
  );
}
