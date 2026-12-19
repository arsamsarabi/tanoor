// What the model is asked for, and how its answer becomes a draft. The shape is deliberately flat (every
// field required, "" for "not stated") so it stays inside structured outputs' limits on optional and union
// fields. The answer is re-checked here with a strict zod schema, then rebuilt as schema.org/Recipe JSON-LD
// and mapped by the same code as a web-page import, so limits, units, durations and cleaning are identical.

import { type ImportedRecipe, isSound, MAX_DOCUMENT_BYTES, recipeFromJsonLd } from '@tanoor/core/import';
import { z } from 'zod';

const text = (max: number): z.ZodString => z.string().max(max);

export const ModelRecipe = z
  .object({
    name: text(500),
    description: text(5000),
    recipeYield: text(200),
    prepTime: text(40),
    cookTime: text(40),
    totalTime: text(40),
    recipeCuisine: text(200),
    author: text(200),
    recipeIngredient: z.array(text(1000)).max(200),
    recipeInstructions: z.array(z.object({ section: text(200), text: text(5000) }).strict()).max(100),
  })
  .strict();
export type ModelRecipe = z.infer<typeof ModelRecipe>;

const str = { type: 'string' } as const;
const fields = (names: readonly string[]): Record<string, typeof str> => Object.fromEntries(names.map((n) => [n, str]));

/** The JSON Schema sent as `output_config.format`: no length or count limits (the API refuses them); zod checks those. */
export const MODEL_RECIPE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name',
    'description',
    'recipeYield',
    'prepTime',
    'cookTime',
    'totalTime',
    'recipeCuisine',
    'author',
    'recipeIngredient',
    'recipeInstructions',
  ],
  properties: {
    ...fields(['name', 'description', 'recipeYield', 'prepTime', 'cookTime', 'totalTime', 'recipeCuisine', 'author']),
    recipeIngredient: { type: 'array', items: str },
    recipeInstructions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['section', 'text'],
        properties: { section: str, text: str },
      },
    },
  },
} as const;

/** The model's answer as a schema.org Recipe node; steps in a named section become a HowToSection. */
function toJsonLd(r: ModelRecipe): Record<string, unknown> {
  const steps: unknown[] = [];
  for (const { section, text: step } of r.recipeInstructions) {
    const name = section.trim();
    const last = steps.at(-1) as { name?: string; itemListElement: unknown[] } | string | undefined;
    if (!name) steps.push(step);
    else if (typeof last === 'object' && last.name === name)
      last.itemListElement.push({ '@type': 'HowToStep', text: step });
    else steps.push({ '@type': 'HowToSection', name, itemListElement: [{ '@type': 'HowToStep', text: step }] });
  }
  return { '@type': 'Recipe', ...r, recipeInstructions: steps };
}

export type DraftOutcome = { recipe: ImportedRecipe } | { failure: 'invalid' | 'no_recipe' | 'too_large' };

/** The draft in the model's answer (JSON text), or why there is none. Never throws on a bad answer. */
export function draftFromAnswer(answer: string): DraftOutcome {
  let json: unknown;
  try {
    json = JSON.parse(answer);
  } catch {
    return { failure: 'invalid' };
  }
  const parsed = ModelRecipe.safeParse(json);
  if (!parsed.success) return { failure: 'invalid' };
  const recipe = recipeFromJsonLd([JSON.stringify(toJsonLd(parsed.data))], () => crypto.randomUUID());
  if (!recipe || !isSound(recipe.document)) return { failure: 'no_recipe' };
  return Buffer.byteLength(JSON.stringify(recipe.document)) > MAX_DOCUMENT_BYTES
    ? { failure: 'too_large' }
    : { recipe };
}
