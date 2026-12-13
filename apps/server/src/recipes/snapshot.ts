// Reading a stored version back as a document that could be saved today. Snapshots are kept as they
// were written (and a restored backup checks them loosely), so old ones are upgraded first.
import { z } from '@hono/zod-openapi';
import { RecipeInput } from './schemas';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

// Steps saved before photos existed have no image key; the API reads them as null.
export const withStepImages = (v: unknown): unknown => {
  if (!isObject(v) || !Array.isArray(v.recipeInstructions)) return v;
  return {
    ...v,
    recipeInstructions: v.recipeInstructions.map((s: unknown) =>
      isObject(s) && Array.isArray(s.itemListElement)
        ? { ...s, itemListElement: s.itemListElement.map((x: Record<string, unknown>) => ({ image: null, ...x })) }
        : s,
    ),
  };
};

// Early saves could keep a group with no name and no lines, which RecipeInput now refuses.
const filled = (sections: unknown, lines: 'items' | 'itemListElement'): unknown =>
  Array.isArray(sections)
    ? sections.filter((s: unknown) => {
        if (!isObject(s) || s.name !== null) return true;
        const list = s[lines];
        return !Array.isArray(list) || list.length > 0;
      })
    : sections;

/** A snapshot's document, upgraded and held to the rules of a save. */
export const StoredDocument = z.preprocess((v: unknown): unknown => {
  const doc = withStepImages(v);
  if (!isObject(doc)) return doc;
  return {
    gallery: [],
    ...doc,
    recipeIngredient: filled(doc.recipeIngredient, 'items'),
    recipeInstructions: filled(doc.recipeInstructions, 'itemListElement'),
  };
}, RecipeInput);
