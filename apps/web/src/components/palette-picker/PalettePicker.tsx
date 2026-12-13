import { type ChangeEvent, type ReactElement, useId, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { currentPalette, setPalette } from '@/lib/palette';
import { cn } from '@/lib/utils';
import { FAMILIES, type FamilyId, PALETTES_BY_SCHEME, type PaletteId, type Scheme } from '@/services/palettes';

const SCHEMES: readonly Scheme[] = ['light', 'dark'];

/** Re-reads whenever a palette is applied: a choice here, or the system switching between light and dark. */
function onPaletteApplied(changed: () => void): () => void {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ['data-palette'] });
  return (): void => observer.disconnect();
}

const showing = (): PaletteId => currentPalette().id;

/** Lower case without accents, so "frappe" finds Frappé. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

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

/** Choose a colour palette for this browser. It applies at once; until then the system's light or dark setting does. */
export function PalettePicker(): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const selected = useSyncExternalStore(onPaletteApplied, showing);
  const [query, setQuery] = useState('');
  const name = (family: FamilyId): string => t(`preferences.colours.families.${family}.name`);
  const sections = SCHEMES.map((scheme: Scheme) => ({
    scheme,
    palettes: PALETTES_BY_SCHEME[scheme].filter((p) => plain(name(p.family)).includes(plain(query))),
  })).filter((section) => section.palettes.length);
  return (
    <div className="flex flex-col gap-5">
      <Input
        type="search"
        aria-label={t('preferences.colours.search')}
        placeholder={t('preferences.colours.search')}
        className="h-11"
        value={query}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setQuery(e.currentTarget.value)}
      />
      <RadioGroup aria-label={t('preferences.colours.title')} value={selected} className="gap-5">
        {sections.map(({ scheme, palettes }) => (
          <section key={scheme} aria-labelledby={`${id}-${scheme}`} className="flex flex-col gap-2">
            <h3 id={`${id}-${scheme}`} className="text-group text-muted-foreground">
              {t(`preferences.colours.${scheme}`)}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {palettes.map((p) => {
                const family = FAMILIES.find((f) => f.id === p.family);
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'relative flex flex-col gap-2 rounded-lg border-2 bg-card p-2 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring',
                      selected === p.id ? 'border-ring' : 'border-input',
                    )}
                  >
                    <Swatches hexes={family?.swatches[scheme] ?? []} />
                    <div className="flex items-center gap-2">
                      {/* On click, not on change: picking the palette already showing still saves it. */}
                      <RadioGroupItem
                        id={`${id}-${p.id}`}
                        value={p.id}
                        className="relative z-10"
                        onClick={(): void => {
                          setPalette(p.id);
                        }}
                      />
                      {/* The label stretches over the whole card, so the card is one big tap target. */}
                      <Label htmlFor={`${id}-${p.id}`} className="min-h-6 after:absolute after:inset-0">
                        {name(p.family)}
                      </Label>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </RadioGroup>
      {sections.length ? null : (
        <p role="status" className="text-small text-muted-foreground">
          {t('preferences.colours.none')}
        </p>
      )}
    </div>
  );
}
