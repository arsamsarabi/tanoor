// The recipe editor's state: the document as the text the author edits. Pure, so it is tested without React.
//
// Decision 3: a value shown as text keeps the stored value beside it (`kept`). Converting back uses the
// stored value while the text is unchanged, so opening and saving a recipe sends the same document:
// no quantity is re-parsed from its rounded text, and P1D does not become PT24H.
import type { Schemas } from '@tanoor/api-client';
import { durationMinutes, formatQuantity, type Quantity, RECIPE_LIMITS } from '@tanoor/core/recipes';

type RecipeInput = Schemas['RecipeInput'];

export interface Typed<T> {
  readonly text: string;
  /** The stored value and the text it was shown as; absent for anything the author typed fresh. */
  readonly kept?: { readonly text: string; readonly value: T };
}

export interface AlternativeDraft {
  readonly name: string;
  readonly quantity: Typed<Quantity>;
  readonly unitText: string;
  readonly preparation: string;
}
export interface IngredientDraft extends AlternativeDraft {
  readonly id: string;
  readonly optional: boolean;
  readonly alternatives: readonly AlternativeDraft[];
}
export interface StepDraft {
  readonly id: string;
  readonly text: string;
  /** Media id of the step's photo. */
  readonly image: string | null;
}
export interface SectionDraft<T> {
  /** For React keys and section edits only; sections have no id in the document. */
  readonly key: string;
  readonly name: string;
  readonly items: readonly T[];
}

export interface RecipeDraft {
  readonly name: string;
  /** Media id of the cover. */
  readonly image: string | null;
  /** The recipe is Unlisted or Public, so it can't be saved without a cover. Not part of the document. */
  readonly coverRequired?: boolean;
  readonly gallery: readonly string[];
  readonly description: string;
  readonly ingredients: readonly SectionDraft<IngredientDraft>[];
  readonly steps: readonly SectionDraft<StepDraft>[];
  readonly yieldValue: string;
  readonly yieldUnit: string;
  /** Durations are typed as whole minutes. */
  readonly prepTime: Typed<string>;
  readonly cookTime: Typed<string>;
  /** Optional: only a total the author types is stored. */
  readonly totalTime: Typed<string>;
  readonly recipeCuisine: string;
  readonly suitableForDiet: RecipeInput['suitableForDiet'];
  readonly allergens: RecipeInput['allergens'];
  readonly difficulty: RecipeInput['difficulty'];
  readonly notes: string;
  readonly citation: string;
  readonly additionalProperty: readonly { readonly name: string; readonly value: string }[];
}

const keep = <T>(value: T | null, format: (v: T) => string): Typed<T> => {
  if (value === null) return { text: '' };
  const text = format(value);
  return { text, kept: { text, value } };
};
const quantityText = (q: Quantity | null): Typed<Quantity> => keep(q, formatQuantity);
const minutesText = (d: string | null): Typed<string> => keep(d, (v: string) => String(durationMinutes(v)));

export const newIngredient = (): IngredientDraft => ({
  id: crypto.randomUUID(),
  name: '',
  quantity: { text: '' },
  unitText: '',
  preparation: '',
  optional: false,
  alternatives: [],
});
export const newAlternative = (): AlternativeDraft => ({
  name: '',
  quantity: { text: '' },
  unitText: '',
  preparation: '',
});
export const newStep = (): StepDraft => ({ id: crypto.randomUUID(), text: '', image: null });
export const newSection = <T>(item: T): SectionDraft<T> => ({ key: crypto.randomUUID(), name: '', items: [item] });

/** A blank recipe: one empty ingredient and one empty step to start typing in. */
export const newRecipeDraft = (): RecipeDraft => ({
  name: '',
  image: null,
  gallery: [],
  description: '',
  ingredients: [newSection(newIngredient())],
  steps: [newSection(newStep())],
  yieldValue: '',
  yieldUnit: '',
  prepTime: { text: '' },
  cookTime: { text: '' },
  totalTime: { text: '' },
  recipeCuisine: '',
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: '',
  citation: '',
  additionalProperty: [],
});

/** The editor's state for a stored recipe. A recipe with no ingredients or steps gets an empty line to type in. */
export function recipeDraftOf(recipe: RecipeInput, coverRequired = false): RecipeDraft {
  const ingredients = recipe.recipeIngredient.map(
    (s): SectionDraft<IngredientDraft> => ({
      key: crypto.randomUUID(),
      name: s.name ?? '',
      items: s.items.map(
        (i): IngredientDraft => ({
          id: i.id,
          name: i.name,
          quantity: quantityText(i.quantity),
          unitText: i.unitText ?? '',
          preparation: i.preparation ?? '',
          optional: i.optional,
          alternatives: i.alternatives.map(
            (a): AlternativeDraft => ({
              name: a.name,
              quantity: quantityText(a.quantity),
              unitText: a.unitText ?? '',
              preparation: a.preparation ?? '',
            }),
          ),
        }),
      ),
    }),
  );
  const steps = recipe.recipeInstructions.map(
    (s): SectionDraft<StepDraft> => ({
      key: crypto.randomUUID(),
      name: s.name ?? '',
      items: s.itemListElement.map((x): StepDraft => ({ id: x.id, text: x.text, image: x.image })),
    }),
  );
  return {
    name: recipe.name,
    image: recipe.image,
    coverRequired,
    gallery: recipe.gallery,
    description: recipe.description ?? '',
    ingredients: ingredients.length ? ingredients : [newSection(newIngredient())],
    steps: steps.length ? steps : [newSection(newStep())],
    yieldValue: recipe.recipeYield ? String(recipe.recipeYield.value) : '',
    yieldUnit: recipe.recipeYield?.unitText ?? '',
    prepTime: minutesText(recipe.prepTime),
    cookTime: minutesText(recipe.cookTime),
    totalTime: minutesText(recipe.totalTime),
    recipeCuisine: recipe.recipeCuisine ?? '',
    suitableForDiet: recipe.suitableForDiet,
    allergens: recipe.allergens,
    difficulty: recipe.difficulty,
    notes: recipe.notes ?? '',
    citation: recipe.citation ?? '',
    additionalProperty: recipe.additionalProperty,
  };
}

// List edits on ingredient or step sections. Items are found by id, which never changes.
type Sections<T> = readonly SectionDraft<T>[];

export const addItem = <T>(sections: Sections<T>, sectionKey: string, item: T): Sections<T> =>
  sections.map((s) => (s.key === sectionKey ? { ...s, items: [...s.items, item] } : s));

export const updateItem = <T extends { id: string }>(
  sections: Sections<T>,
  id: string,
  patch: Partial<T>,
): Sections<T> => sections.map((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));

export const removeItem = <T extends { id: string }>(sections: Sections<T>, id: string): Sections<T> =>
  sections.map((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));

/** Moves an item up (-1) or down (1) within its section; a move off either end is ignored. */
export function moveItem<T extends { id: string }>(sections: Sections<T>, id: string, by: -1 | 1): Sections<T> {
  return sections.map((s) => {
    const from = s.items.findIndex((i) => i.id === id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= s.items.length) return s;
    const items = [...s.items];
    [items[from], items[to]] = [items[to] as T, items[from] as T];
    return { ...s, items };
  });
}

/** Adds an empty alternative, up to the limit of five. */
export const addAlternative = (item: IngredientDraft): IngredientDraft =>
  item.alternatives.length >= RECIPE_LIMITS.alternatives
    ? item
    : { ...item, alternatives: [...item.alternatives, newAlternative()] };

/** The number of each group's first line when lines are numbered across groups, such as [1, 4, 6]. */
export const firstNumbers = (lengths: readonly number[]): number[] =>
  lengths.map((_: number, i: number): number => lengths.slice(0, i).reduce((sum: number, n: number) => sum + n, 1));
