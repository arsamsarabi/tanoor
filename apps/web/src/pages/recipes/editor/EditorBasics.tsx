import { DIFFICULTIES, type Difficulty, RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, ReactElement } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { RecipeDraft } from '@/services';
import { TextAreaField } from './fields';

interface Props {
  readonly draft: RecipeDraft;
  readonly update: (patch: Partial<RecipeDraft>) => void;
  /** The translated error for a field path, from the last failed submit. */
  readonly err: (field: string) => string | undefined;
}

const NO_DIFFICULTY = 'none';
const LONG: number = RECIPE_LIMITS.longText;
const SHORT: number = RECIPE_LIMITS.name;

/** The editor's Basics tab: name, description, cuisine, difficulty, yield and times. */
export function EditorBasics({ draft, update, err }: Props): ReactElement {
  const { t } = useTranslation();
  const difficultyId = useId();
  const text =
    (field: 'name' | 'description' | 'recipeCuisine' | 'yieldValue' | 'yieldUnit') =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void =>
      update({ [field]: e.currentTarget.value });
  const time =
    (field: 'prepTime' | 'cookTime' | 'totalTime') =>
    (e: ChangeEvent<HTMLInputElement>): void =>
      update({ [field]: { ...draft[field], text: e.currentTarget.value } });
  return (
    <>
      <TextField
        label={t('recipes.editor.name')}
        value={draft.name}
        maxLength={SHORT}
        required
        error={err('name')}
        onChange={text('name')}
      />
      <TextAreaField
        label={t('recipes.editor.description')}
        value={draft.description}
        maxLength={LONG}
        onChange={text('description')}
      />
      <TextField
        label={t('recipes.editor.cuisine')}
        value={draft.recipeCuisine}
        maxLength={SHORT}
        onChange={text('recipeCuisine')}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={difficultyId}>{t('recipes.editor.difficulty')}</Label>
        <Select
          value={draft.difficulty ?? NO_DIFFICULTY}
          onValueChange={(v: string): void =>
            update({ difficulty: (DIFFICULTIES as readonly string[]).includes(v) ? (v as Difficulty) : null })
          }
        >
          <SelectTrigger id={difficultyId} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={NO_DIFFICULTY}>{t('recipes.difficulty.none')}</SelectItem>
            {DIFFICULTIES.map((d: Difficulty) => (
              <SelectItem key={d} value={d}>
                {t(`recipes.difficulty.${d}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('recipes.editor.yieldValue')}
          inputMode="decimal"
          value={draft.yieldValue}
          maxLength={20}
          error={err('recipeYield')}
          onChange={text('yieldValue')}
        />
        <TextField
          label={t('recipes.editor.yieldUnit')}
          hint={t('recipes.editor.yieldUnitHint')}
          value={draft.yieldUnit}
          maxLength={SHORT}
          onChange={text('yieldUnit')}
        />
        <TextField
          label={t('recipes.editor.prepTime')}
          inputMode="numeric"
          value={draft.prepTime.text}
          maxLength={6}
          error={err('prepTime')}
          onChange={time('prepTime')}
        />
        <TextField
          label={t('recipes.editor.cookTime')}
          inputMode="numeric"
          value={draft.cookTime.text}
          maxLength={6}
          error={err('cookTime')}
          onChange={time('cookTime')}
        />
        <TextField
          label={t('recipes.editor.totalTime')}
          hint={t('recipes.editor.totalTimeHint')}
          inputMode="numeric"
          value={draft.totalTime.text}
          maxLength={6}
          error={err('totalTime')}
          onChange={time('totalTime')}
        />
      </div>
    </>
  );
}
