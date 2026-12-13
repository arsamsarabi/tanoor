import { IconAlertTriangle } from '@tabler/icons-react';
import { type ChangeEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  CONVERTER_CATEGORIES,
  CONVERTER_INGREDIENTS,
  type ConverterCategory,
  type ConverterForm,
  type ConverterLine,
  type ConverterResult,
  converterResult,
  converterStart,
  unitSymbol,
  unitsFrom,
  unitsTo,
  withCategory,
  withFrom,
  withLine,
} from '@/services';

interface Option {
  readonly value: string;
  readonly label: string;
}

function Choice({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly Option[];
  readonly placeholder?: string;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full text-base">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper">
          {options.map((o: Option) => (
            <SelectItem key={o.value} value={o.value} className="min-h-11">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Result({
  id,
  form,
  result,
}: {
  readonly id: string;
  readonly form: ConverterForm;
  readonly result: ConverterResult;
}): ReactElement {
  const { t } = useTranslation();
  return (
    // An <output> is a polite live region: the new figure is read once typing pauses.
    <output id={id} className="flex flex-col gap-1 rounded-xl bg-muted p-5">
      {result.status === 'ok' ? (
        <>
          <span className="font-heading text-title break-words tabular-nums">
            {result.approximate ? (
              <>
                <span aria-hidden>≈ </span>
                <span className="sr-only">{t('converter.about')} </span>
              </>
            ) : null}
            {/* A dash between negative figures reads as another minus sign. */}
            {result.parts.join(result.parts.some((p) => p.startsWith('-')) ? ` ${t('converter.rangeTo')} ` : '–')}{' '}
            {form.to === 'cup' ? t(result.plural ? 'converter.cups' : 'converter.cup') : unitSymbol(form.to)}
          </span>
          <span className="text-small">{t(result.approximate ? 'converter.approximate' : 'converter.universal')}</span>
        </>
      ) : (
        <span className="text-body">
          {t(
            result.status === 'empty'
              ? 'converter.empty'
              : form.category === 'temperature'
                ? 'converter.invalidTemperature'
                : 'converter.invalid',
          )}
        </span>
      )}
    </output>
  );
}

/**
 * The kitchen converter, on its own page and in a recipe's sheet. It works entirely in the browser.
 * `lines` are a recipe's ingredients that can fill it in.
 */
export function Converter({ lines = [] }: { readonly lines?: readonly ConverterLine[] }): ReactElement {
  const { t } = useTranslation();
  const amountId = useId();
  const resultId = useId();
  const [form, setForm] = useState<ConverterForm>(() => converterStart('weight'));
  // Which recipe line filled the form; any edit by hand lets go of it.
  const [picked, setPicked] = useState('');
  const edit = (next: ConverterForm): void => {
    setPicked('');
    setForm(next);
  };
  const result = converterResult(form);
  const unit = (u: string): Option => ({ value: u, label: t(`converter.units.${u}`) });
  return (
    // A container, so From and To sit side by side only where the unit names fit, page or sheet.
    <div className="@container flex flex-col gap-4">
      {lines.length ? (
        <Choice
          label={t('converter.fromRecipe')}
          placeholder={t('converter.pickLine')}
          value={picked}
          options={lines.map((l: ConverterLine) => ({ value: l.id, label: l.label }))}
          onChange={(id: string): void => {
            const line = lines.find((l: ConverterLine) => l.id === id);
            if (!line) return;
            setPicked(id);
            setForm(withLine(form, line));
          }}
        />
      ) : null}
      <Choice
        label={t('converter.kind')}
        value={form.category}
        options={CONVERTER_CATEGORIES.map((c: ConverterCategory) => ({
          value: c,
          label: t(`converter.categories.${c}`),
        }))}
        onChange={(c: string): void => edit(withCategory(form, c as ConverterCategory))}
      />
      {form.category === 'ingredient' ? (
        <>
          <Choice
            label={t('converter.ingredient')}
            value={form.ingredient}
            options={CONVERTER_INGREDIENTS.map((i) => ({ value: i, label: t(`converter.ingredients.${i}`) }))}
            // Keeps the line's amount: choosing what it is comes after picking it.
            onChange={(i: string): void => setForm({ ...form, ingredient: i as ConverterForm['ingredient'] })}
          />
          <Alert role="note">
            <IconAlertTriangle aria-hidden />
            <AlertTitle>{t('converter.warningTitle')}</AlertTitle>
            <AlertDescription className="text-foreground">{t('converter.warningBody')}</AlertDescription>
          </Alert>
        </>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor={amountId}>{t('converter.amount')}</Label>
        <Input
          id={amountId}
          value={form.amount}
          autoComplete="off"
          aria-invalid={result.status === 'invalid'}
          aria-describedby={result.status === 'invalid' ? resultId : undefined}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => edit({ ...form, amount: e.target.value })}
        />
      </div>
      <div className="grid gap-3 @md:grid-cols-2">
        <Choice
          label={t('converter.from')}
          value={form.from}
          options={unitsFrom(form.category).map(unit)}
          onChange={(u: string): void => edit(withFrom(form, u))}
        />
        <Choice
          label={t('converter.to')}
          value={form.to}
          options={unitsTo(form.category, form.from).map(unit)}
          onChange={(u: string): void => edit({ ...form, to: u })}
        />
      </div>
      <Result id={resultId} form={form} result={result} />
      {form.category === 'weight' && (form.from === 'oz' || form.to === 'oz') ? (
        <p className="text-small text-muted-foreground">{t('converter.weightOunces')}</p>
      ) : null}
      <p className="text-small text-muted-foreground">{t('converter.usSizes')}</p>
      {/* A recipe's ingredient lines can't say what weighs what, so point at the one path that asks. */}
      {form.category !== 'ingredient' ? (
        <p className="text-small text-muted-foreground">{t('converter.weightToVolume')}</p>
      ) : null}
    </div>
  );
}
