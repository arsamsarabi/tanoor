// An adaptation is a Private copy of a readable recipe that remembers where it came from (schema.org isBasedOn).
import type { RecipeDocument } from './document';

export interface AdaptationSource {
  id: string;
  versionId: string;
  document: RecipeDocument;
}

/** Everything but the cover is copied; the copy shares no mutable data with the original. */
export function adaptationOf(parent: AdaptationSource): {
  document: RecipeDocument;
  parentRecipeId: string;
  adaptedFromVersionId: string;
} {
  return {
    document: { ...structuredClone(parent.document), image: null },
    parentRecipeId: parent.id,
    adaptedFromVersionId: parent.versionId,
  };
}
