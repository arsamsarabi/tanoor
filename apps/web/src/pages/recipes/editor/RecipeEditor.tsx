import { IconCheck, IconTrash, IconX } from '@tabler/icons-react';
import { RECIPE_LIMITS } from '@tanoor/core/recipes';
import { useBlocker } from '@tanstack/react-router';
import type { ChangeEvent, FormEvent, ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LabelFields, PhotoPicker, TextField, UnsavedTag } from '@/components';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { RecipeInput } from '@/hooks';
import { cn } from '@/lib/utils';
import {
  addIngredients,
  type IngredientDraft,
  newIngredient,
  newStep,
  type RecipeDraft,
  type SectionDraft,
  type StepDraft,
  updateItem,
} from '@/services';
import { EditorBasics } from './EditorBasics';
import { EditorPhotos } from './EditorPhotos';
import { EditorPreview } from './EditorPreview';
import { ListError, TextAreaField } from './fields';
import { IngredientFields, IngredientMenuItems } from './IngredientFields';
import { PasteList } from './PasteList';
import { SectionsEditor } from './SectionsEditor';
import { type EditorView, useRecipeEditor } from './useRecipeEditor';

interface Props {
  readonly initial: RecipeDraft;
  readonly initialTab?: EditorView | undefined;
  /** Read live, not from the draft: a visibility change bumps no version, so the form isn't rebuilt. */
  readonly coverRequired?: boolean;
  readonly onSave: (document: RecipeInput) => void;
  readonly onCancel: () => void;
  readonly saving: boolean;
  /** Shown in the action bar: a save failure, with any action it offers. */
  readonly saveError?: ReactNode;
}

const TABS: readonly EditorView[] = ['basics', 'ingredients', 'method', 'details', 'photos', 'preview'];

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
      // Preview's sticky ingredients sit 1.5rem below the editor's sticky bar (69 px tall from md) rather than under it.
      // shortcut: the 6rem is a constant, not measured, so a save error that grows the bar overlaps it; measure the bar if that bites.
      className={cn('flex flex-col gap-6 text-base', value === 'preview' ? 'md:[--sticky-top:6rem]' : 'max-w-2xl')}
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

const LONG: number = RECIPE_LIMITS.longText;
// Stable, so the blocker registers again only when `disabled` flips, not on every keystroke.
const BLOCK = (): boolean => true;

/** The full-page recipe form (Decision 10), in tabs under a sticky action bar. Nothing is sent while a field has an error. */
export function RecipeEditor({
  initial,
  initialTab,
  coverRequired,
  onSave,
  onCancel,
  saving,
  saveError,
}: Props): ReactElement {
  const { t } = useTranslation();
  const { draft, update, errorFor, tab, setTab, formRef, submit } = useRecipeEditor(initial, initialTab, coverRequired);
  const err = (field: string): string | undefined => {
    const key = errorFor(field);
    return key ? t(key) : undefined;
  };
  const text =
    (field: 'notes' | 'citation') =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void =>
      update({ [field]: e.currentTarget.value });
  // Any way out with unsaved changes (Cancel, the dock, the logo, a tab close) asks first, since leaving throws them away.
  // A successful save navigates with ignoreBlocker.
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const blocker = useBlocker({
    shouldBlockFn: BLOCK,
    disabled: saving || !dirty,
    withResolver: true,
  });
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
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 sm:ms-auto">
              <UnsavedTag show={dirty && !saving} />
              <Button type="button" variant="outline" className="h-11 px-4" onClick={onCancel}>
                <IconX aria-hidden />
                {t('recipes.editor.cancel')}
              </Button>
              <Button type="submit" className="h-11 px-6" disabled={saving}>
                <IconCheck aria-hidden />
                {saving ? t('recipes.editor.saving') : t('recipes.editor.save')}
              </Button>
            </div>
          </div>
          {saveError}
        </div>
        <AlertDialog
          open={blocker.status === 'blocked'}
          onOpenChange={(open: boolean): void => void (open || blocker.reset?.())}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('recipes.editor.discard.title')}</AlertDialogTitle>
              <AlertDialogDescription>{t('recipes.editor.discard.body')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4">{t('recipes.editor.discard.keep')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={(): void => blocker.proceed?.()}>
                <IconTrash aria-hidden />
                {t('recipes.editor.discard.confirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Panel value="basics" tab={tab}>
          <EditorBasics draft={draft} update={update} err={err} />
        </Panel>

        <Panel value="ingredients" tab={tab}>
          <ListError message={err('recipeIngredient')} />
          <p className="text-small text-muted-foreground">{t('recipes.editor.ingredients.amountHint')}</p>
          <SectionsEditor
            variant="row"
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
            menuItems={(item: IngredientDraft, n: number): ReactNode => (
              <IngredientMenuItems
                item={item}
                n={n}
                onChange={(next: IngredientDraft): void =>
                  update({ ingredients: updateItem(draft.ingredients, item.id, next) })
                }
              />
            )}
            groupActions={(section: SectionDraft<IngredientDraft>): ReactNode => (
              <PasteList
                onAdd={(items: IngredientDraft[]): void =>
                  update({ ingredients: addIngredients(draft.ingredients, section.key, items) })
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
              <div className="flex flex-col gap-3">
                <TextAreaField
                  label={t('recipes.editor.steps.text', { n })}
                  value={step.text}
                  maxLength={LONG}
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>): void =>
                    update({ steps: updateItem(draft.steps, step.id, { text: e.currentTarget.value }) })
                  }
                />
                <PhotoPicker
                  compact
                  value={step.image}
                  onChange={(image: string | null): void =>
                    update({ steps: updateItem(draft.steps, step.id, { image }) })
                  }
                  label={t('photos.step.add', { n })}
                  alt={t('photos.step.label', { n })}
                />
              </div>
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

        <Panel value="photos" tab={tab}>
          <EditorPhotos draft={draft} update={update} err={err} />
        </Panel>

        <Panel value="preview" tab={tab}>
          {tab === 'preview' ? (
            <EditorPreview draft={draft} coverRequired={coverRequired} onFix={(): void => void submit()} />
          ) : null}
        </Panel>
      </Tabs>
    </form>
  );
}
