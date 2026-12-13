import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { followSystem, getPalettePreference, setPalette } from '@/lib/palette';
import { cn } from '@/lib/utils';
import { FAMILIES, isPaletteId, PALETTES_BY_SCHEME, type PaletteId, type Scheme } from '@/services/palettes';

const SCHEMES: readonly Scheme[] = ['light', 'dark'];
const SYSTEM = 'system';
type Selected = PaletteId | typeof SYSTEM;

/** The saved palette, or "system" when none is saved. */
function selection(): Selected {
  const preference = getPalettePreference();
  return preference && isPaletteId(preference) ? preference : SYSTEM;
}

/** One palette's colours. Decorative: the name says which palette it is. */
function Swatches({ hexes }: { readonly hexes: readonly string[] }): ReactElement {
  return (
    <div aria-hidden="true" className="flex h-8 overflow-hidden rounded-md border">
      {hexes.map((hex: string, i: number) => (
        // Inline colours: each swatch shows another palette's colour, which no token of the current one holds.
        <span key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
      ))}
    </div>
  );
}

/** Follow the device, or choose a colour palette for this browser. It applies at once. */
export function PalettePicker(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const [selected, setSelected] = useState(selection);
  const choose = (value: string): void => {
    if (value === SYSTEM) followSystem();
    else if (isPaletteId(value)) setPalette(value);
    else return;
    setSelected(selection());
  };
  const card =
    'relative flex rounded-lg border-2 bg-card transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring';
  return (
    <RadioGroup aria-label={t('preferences.colours.title')} value={selected} onValueChange={choose} className="gap-5">
      <div className={cn(card, 'items-center gap-3 p-3', selected === SYSTEM ? 'border-ring' : 'border-input')}>
        <RadioGroupItem id={`${id}-system`} value={SYSTEM} className="relative z-10" />
        <Label htmlFor={`${id}-system`} className="min-h-6 text-base after:absolute after:inset-0">
          {t('preferences.colours.system')}
        </Label>
      </div>
      {SCHEMES.map((scheme: Scheme) => (
        <section key={scheme} aria-labelledby={`${id}-${scheme}`} className="flex flex-col gap-2">
          <h3 id={`${id}-${scheme}`} className="text-group text-muted-foreground">
            {t(`preferences.colours.${scheme}`)}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PALETTES_BY_SCHEME[scheme].map((p) => {
              const family = FAMILIES.find((f) => f.id === p.family);
              return (
                <div
                  key={p.id}
                  className={cn(card, 'flex-col gap-2 p-2', selected === p.id ? 'border-ring' : 'border-input')}
                >
                  <Swatches hexes={family?.swatches[scheme] ?? []} />
                  <div className="flex items-center gap-2">
                    <RadioGroupItem id={`${id}-${p.id}`} value={p.id} className="relative z-10" />
                    {/* The label stretches over the whole card, so the card is one big tap target. */}
                    <Label htmlFor={`${id}-${p.id}`} className="min-h-6 after:absolute after:inset-0">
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
