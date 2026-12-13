// Draft → the document the API takes. Blank lines and unnamed empty groups are dropped (a named one
// is kept, so a stored one round-trips) and blank text becomes null. Anything that can't be read becomes
// a field error with an i18n key, because the server answers a bad document with only a plain 400.
import type { Schemas } from '@tanoor/api-client';
import { type DocumentProblem, documentProblems, minutesDuration, parseQuantity } from '@tanoor/core/recipes';
import type { AlternativeDraft, RecipeDraft, StepDraft, Typed } from './draft';

type RecipeInput = Schemas['RecipeInput'];
type Ingredient = Schemas['IngredientItem'];
type Alternative = Schemas['IngredientAlternative'];

export interface FieldError {
  /** A document field, or a path into it: `recipeIngredient.<id>.quantity`, `recipeIngredient.<id>.alternatives.<n>.name`. */
  readonly field: string;
  /** The message's key in en.json. */
  readonly key: string;
}
export type ConvertResult =
  | { readonly ok: true; readonly document: RecipeInput }
  | { readonly ok: false; readonly errors: readonly FieldError[] };

const PROBLEM_KEYS: Record<DocumentProblem['code'], string> = {
  duplicate_id: 'recipes.editor.errors.duplicateId',
  too_many: 'recipes.editor.errors.tooMany',
  duplicate_label: 'recipes.editor.errors.duplicateLabel',
};

const text = (s: string): string | null => s.trim() || null;
const blank = (a: AlternativeDraft): boolean =>
  !(a.name.trim() || a.quantity.text.trim() || a.unitText.trim() || a.preparation.trim());
/** The stored value while the text is unchanged (Decision 3), else the parsed text; undefined when it doesn't parse. */
const read = <T>(t: Typed<T>, parse: (s: string) => T | null): T | null | undefined =>
  t.kept && t.text === t.kept.text ? t.kept.value : text(t.text) === null ? null : (parse(t.text.trim()) ?? undefined);
const minutes = (s: string): string | null => (/^\d+$/.test(s) && Number(s) > 0 ? minutesDuration(Number(s)) : null);

/** `coverRequired`: the stored recipe is Unlisted or Public now, so it can't be saved without a cover. */
export function draftToDocument(draft: RecipeDraft, coverRequired = false): ConvertResult {
  const errors: FieldError[] = [];
  const fail = (field: string, key: string): null => {
    errors.push({ field, key: `recipes.editor.errors.${key}` });
    return null;
  };

  const name = text(draft.name) ?? fail('name', 'nameRequired') ?? '';
  if (coverRequired && draft.image === null) fail('image', 'coverRequired');

  const yieldValue = text(draft.yieldValue);
  const yieldUnit = text(draft.yieldUnit);
  const yieldNumber = Number(yieldValue);
  const recipeYield =
    yieldValue === null && yieldUnit === null
      ? null
      : yieldUnit !== null && yieldValue !== null && Number.isFinite(yieldNumber) && yieldNumber > 0
        ? { value: yieldNumber, unitText: yieldUnit }
        : fail('recipeYield', 'yield');

  const duration = (field: 'prepTime' | 'cookTime' | 'totalTime'): string | null => {
    const d = read(draft[field], minutes);
    return d === undefined ? fail(field, 'duration') : d;
  };
  const prepTime = duration('prepTime');
  const cookTime = duration('cookTime');
  const totalTime = duration('totalTime');

  const alternative = (a: AlternativeDraft, path: string): Alternative => {
    const quantity = read(a.quantity, parseQuantity);
    return {
      name: text(a.name) ?? fail(`${path}.name`, 'ingredientName') ?? '',
      quantity: quantity === undefined ? fail(`${path}.quantity`, 'quantity') : quantity,
      unitText: text(a.unitText),
      preparation: text(a.preparation),
    };
  };
  const recipeIngredient = draft.ingredients
    .map((s) => ({
      name: text(s.name),
      items: s.items
        .filter((i) => !blank(i) || i.alternatives.some((a) => !blank(a)))
        .map(
          (i): Ingredient => ({
            id: i.id,
            ...alternative(i, `recipeIngredient.${i.id}`),
            optional: i.optional,
            alternatives: i.alternatives.flatMap((a, n) =>
              blank(a) ? [] : [alternative(a, `recipeIngredient.${i.id}.alternatives.${n}`)],
            ),
          }),
        ),
    }))
    .filter((s) => s.name !== null || s.items.length);

  const recipeInstructions = draft.steps
    .map((s) => ({
      name: text(s.name),
      itemListElement: s.items.flatMap((x: StepDraft) =>
        text(x.text) ? [{ id: x.id, text: x.text.trim(), image: x.image }] : [],
      ),
    }))
    .filter((s) => s.name !== null || s.itemListElement.length);

  const document: RecipeInput = {
    name,
    description: text(draft.description),
    image: draft.image,
    gallery: [...draft.gallery],
    recipeIngredient,
    recipeInstructions,
    recipeYield,
    prepTime,
    cookTime,
    totalTime,
    recipeCuisine: text(draft.recipeCuisine),
    suitableForDiet: draft.suitableForDiet,
    allergens: draft.allergens,
    difficulty: draft.difficulty,
    notes: text(draft.notes),
    citation: text(draft.citation),
    // Not editable in E02 (API only): passed through as stored.
    additionalProperty: [...draft.additionalProperty],
  };
  for (const p of documentProblems(document)) errors.push({ field: p.field, key: PROBLEM_KEYS[p.code] });
  return errors.length ? { ok: false, errors } : { ok: true, document };
}
