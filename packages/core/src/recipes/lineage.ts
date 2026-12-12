// An adaptation is a Private copy of a readable recipe that remembers where it came from (schema.org isBasedOn).
import type { RecipeDocument } from './document';

// The adapter adds their own photos: the cover (so the copy can't be shared on the original's photo),
// step photos and the gallery all stay with the original.
const withoutPhotos = (doc: RecipeDocument): RecipeDocument => ({
  ...doc,
  image: null,
  gallery: [],
  recipeInstructions: doc.recipeInstructions.map((s) => ({
    ...s,
    itemListElement: s.itemListElement.map((x) => ({ ...x, image: null })),
  })),
});

export interface AdaptationSource {
  id: string;
  versionId: string;
  document: RecipeDocument;
}

/** Everything but the photos is copied; the copy shares no mutable data with the original. */
export function adaptationOf(parent: AdaptationSource): {
  document: RecipeDocument;
  parentRecipeId: string;
  adaptedFromVersionId: string;
} {
  return {
    document: withoutPhotos(structuredClone(parent.document)),
    parentRecipeId: parent.id,
    adaptedFromVersionId: parent.versionId,
  };
}
