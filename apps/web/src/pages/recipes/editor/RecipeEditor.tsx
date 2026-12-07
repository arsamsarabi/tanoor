import { DIFFICULTIES, type Difficulty, RECIPE_LIMITS } from '@tanoor/core/recipes';
import type { ChangeEvent, FormEvent, ReactElement, ReactNode } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LabelFields, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { RecipeInput } from '@/hooks';
import { cn } from '@/lib/utils';
import { type IngredientDraft, newIngredient, newStep, type RecipeDraft, type StepDraft, updateItem } from '@/services';
import { EditorPreview } from './EditorPreview';
import { ListError, TextAreaField } from './fields';
import { IngredientFields } from './IngredientFields';
import { SectionsEditor } from './SectionsEditor';
import { type EditorView, useRecipeEditor } from './useRecipeEditor';

interface Props {
  readonly initial: RecipeDraft;
  readonly onSave: (document: RecipeInput) => void;
  readonly onCancel: () => void;
  readonly saving: boolean;
  /** Shown in the action bar: a save failure, with any action it offers. */
  readonly saveError?: ReactNode;
}

const TABS: readonly EditorView[] = ['basics', 'ingredients', 'method', 'details', 'preview'];

/**
 * A tab that stays mounted while hidden, so the draft, field ids and error focus survive a tab change.
 * Form tabs keep to a reading width; Preview is as wide as the recipe page.
 */
function Panel({
  value,
  tab,
  children,
}: {
  readonly value: EditorView;
  readonly tab: EditorView;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <TabsContent
      value={value}
      forceMount
      hidden={value !== tab}
      className={cn('flex flex-col gap-6 text-base', value !== 'preview' && 'max-w-2xl')}
    >
      {children}
    </TabsContent>
  );
}

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0">
      <h2 className="font-heading text-section">{title}</h2>
      {children}
    </section>
  );
}

const NO_DIFFICULTY = 'none';
const LONG: number = RECIPE_LIMITS.longText;
const SHORT: number = RECIPE_LIMITS.name;

/** The full-page recipe form (Decision 10), in tabs under a sticky action bar. Nothing is sent while a field has an error. */
export function RecipeEditor({ initial, onSave, onCancel, saving, saveError }: Props): ReactElement {
  const { t } = useTranslation();
  const difficultyId = useId();
  const { draft, update, errorFor, tab, setTab, formRef, submit } = useRecipeEditor(initial);
  const err = (field: string): string | undefined => {
    const key = errorFor(field);
    return key ? t(key) : undefined;
  };
  const text =
    (field: 'name' | 'description' | 'recipeCuisine' | 'notes' | 'citation' | 'yieldValue' | 'yieldUnit') =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void =>
      update({ [field]: e.currentTarget.value });
  const time =
    (field: 'prepTime' | 'cookTime' | 'totalTime') =>
    (e: ChangeEvent<HTMLInputElement>): void =>
      update({ [field]: { ...draft[field], text: e.currentTarget.value } });
  const onSubmit = (e: FormEvent): void => {
    e.preventDefault();
    const document = submit();
    if (document) onSave(document);
  };

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit}>
      <Tabs value={tab} onValueChange={(v: string): void => setTab(v as EditorView)} className="gap-6">
        {/* Top, not bottom: the dock owns the bottom edge, and on phones the keyboard would push a bottom bar over the fields. */}
        <div className="sticky top-0 z-30 -mx-4 flex flex-col gap-2 border-b bg-background px-4 py-2 md:-mx-8 md:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {/* On phones the tabs scroll sideways rather than wrap; the padding leaves room for the focus ring. */}
            <TabsList
              variant="line"
              className="w-full min-w-0 justify-start overflow-x-auto overflow-y-hidden p-1 sm:w-auto"
            >
              {TABS.map((v: EditorView) => (
                <TabsTrigger key={v} value={v} className="h-11 flex-none px-3 text-base">
                  {t(`recipes.editor.tabs.${v}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="flex justify-end gap-2 sm:ms-auto">
              <Button type="button" variant="outline" className="h-11 px-4" onClick={onCancel}>
                {t('recipes.editor.cancel')}
              </Button>
              <Button type="submit" className="h-11 px-6" disabled={saving}>
                {saving ? t('recipes.editor.saving') : t('recipes.editor.save')}
              </Button>
            </div>
          </div>
          {saveError}
        </div>

        <Panel value="basics" tab={tab}>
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
              <SelectTrigger id={difficultyId} className="w-full data-[size=default]:h-11">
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
        </Panel>

        <Panel value="ingredients" tab={tab}>
          <ListError message={err('recipeIngredient')} />
          <SectionsEditor
            sections={draft.ingredients}
            onChange={(ingredients: RecipeDraft['ingredients']): void => update({ ingredients })}
            newItem={newIngredient}
            copy="recipes.editor.ingredients"
            renderItem={(item: IngredientDraft, n: number): ReactNode => (
              <IngredientFields
                item={item}
                n={n}
                errorFor={errorFor}
                onChange={(next: IngredientDraft): void =>
                  update({ ingredients: updateItem(draft.ingredients, item.id, next) })
                }
              />
            )}
          />
        </Panel>

        <Panel value="method" tab={tab}>
          <ListError message={err('recipeInstructions')} />
          <SectionsEditor
            sections={draft.steps}
            onChange={(steps: RecipeDraft['steps']): void => update({ steps })}
            newItem={newStep}
            copy="recipes.editor.steps"
            renderItem={(step: StepDraft, n: number): ReactNode => (
              <TextAreaField
                label={t('recipes.editor.steps.text', { n })}
                value={step.text}
                maxLength={LONG}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>): void =>
                  update({ steps: updateItem(draft.steps, step.id, { text: e.currentTarget.value }) })
                }
              />
            )}
          />
        </Panel>

        <Panel value="details" tab={tab}>
          <Group title={t('recipes.editor.sections.labels')}>
            <LabelFields
              dietsLegend={t('recipes.editor.diets')}
              allergensLegend={t('recipes.editor.allergens')}
              diets={draft.suitableForDiet}
              allergens={draft.allergens}
              onDiets={(suitableForDiet: RecipeDraft['suitableForDiet']): void => update({ suitableForDiet })}
              onAllergens={(allergens: RecipeDraft['allergens']): void => update({ allergens })}
            />
          </Group>
          <Group title={t('recipes.editor.sections.more')}>
            <TextAreaField
              label={t('recipes.editor.notes')}
              value={draft.notes}
              maxLength={LONG}
              onChange={text('notes')}
            />
            <TextField
              label={t('recipes.editor.citation')}
              hint={t('recipes.editor.citationHint')}
              value={draft.citation}
              maxLength={LONG}
              onChange={text('citation')}
            />
          </Group>
        </Panel>

        <Panel value="preview" tab={tab}>
          {tab === 'preview' ? <EditorPreview draft={draft} onFix={(): void => void submit()} /> : null}
        </Panel>
      </Tabs>
    </form>
  );
}
