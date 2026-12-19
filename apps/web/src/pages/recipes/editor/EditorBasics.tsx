import { IconMinus, IconPlus } from '@tabler/icons-react';
import { DIFFICULTIES, type Difficulty, RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components';
import { PillChoice } from '@/components/pill-choice';
import { Button } from '@/components/ui/button';
import type { RecipeDraft } from '@/services';
import { Group, TextAreaField } from './fields';
import type { RecipeEditor } from './useRecipeEditor';

interface Props {
  readonly draft: RecipeDraft;
  readonly update: RecipeEditor['update'];
  /** The translated error for a field path, from the last failed submit. */
  readonly err: (field: string) => string | undefined;
}

const NO_DIFFICULTY = 'none';
type Level = Difficulty | typeof NO_DIFFICULTY;
const LONG: number = RECIPE_LIMITS.longText;
const SHORT: number = RECIPE_LIMITS.name;

/** The editor's Basics tab: name, description, cuisine, difficulty, yield and times. */
export function EditorBasics({ draft, update, err }: Props): ReactElement {
  const { t } = useTranslation();
  const text =
    (field: 'name' | 'description' | 'recipeCuisine' | 'yieldValue' | 'yieldUnit') =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void =>
      update({ [field]: e.currentTarget.value });
  const time =
    (field: 'prepTime' | 'cookTime' | 'totalTime') =>
    (e: ChangeEvent<HTMLInputElement>): void => {
      const text = e.currentTarget.value;
      update((d) => ({ [field]: { ...d[field], text } }));
    };
  // Anything that isn't a number yet counts as none, so the first press gives one.
  const count = Number(draft.yieldValue) || 0;
  const step = (by: 1 | -1): void => update({ yieldValue: String(Math.max(1, Math.floor(count) + by)) });
  return (
    <>
      <Group title={t('recipes.editor.sections.about')}>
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
        <PillChoice<Level>
          legend={t('recipes.editor.difficulty')}
          value={draft.difficulty ?? NO_DIFFICULTY}
          options={[NO_DIFFICULTY, ...DIFFICULTIES].map((d) => [d as Level, t(`recipes.difficulty.${d}`)] as const)}
          onChange={(v: Level): void => update({ difficulty: v === NO_DIFFICULTY ? null : v })}
        />
      </Group>
      <Group title={t('recipes.editor.sections.servesAndTime')}>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            {/* The margin lines the buttons up with the input, under its label. */}
            <Button
              type="button"
              variant="outline"
              className="mt-7 size-11 shrink-0"
              aria-label={t('recipes.editor.fewer')}
              disabled={count <= 1}
              onClick={() => step(-1)}
            >
              <IconMinus aria-hidden />
            </Button>
            <div className="min-w-0 flex-1">
              <TextField
                label={t('recipes.editor.yieldValue')}
                inputMode="decimal"
                value={draft.yieldValue}
                maxLength={20}
                error={err('recipeYield')}
                onChange={text('yieldValue')}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-7 size-11 shrink-0"
              aria-label={t('recipes.editor.more')}
              onClick={() => step(1)}
            >
              <IconPlus aria-hidden />
            </Button>
          </div>
          <TextField
            label={t('recipes.editor.yieldUnit')}
            hint={t('recipes.editor.yieldUnitHint')}
            value={draft.yieldUnit}
            maxLength={SHORT}
            onChange={text('yieldUnit')}
          />
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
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
      </Group>
    </>
  );
}
