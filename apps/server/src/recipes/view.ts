// Maps recipe rows to the API's response shapes. Who may see the original is decided by the caller
// (canLinkOriginal); this only shapes what it is given.
import type { z } from '@hono/zod-openapi';
import { DOCUMENT_FIELDS, type RecipeDocument, totalTime, withPhotoFields } from '@tanoor/core/recipes';
import type { repo } from '@tanoor/db';
import type { Recipe, RecipeSummary, RecipeVersion, RecipeVersionSummary } from './schemas';

type Row = repo.RecipeRow;

/** The document fields of a row. Columns map one-to-one onto RecipeDocument, so the cast holds. */
export const documentOf = (row: Row): RecipeDocument =>
  withPhotoFields(Object.fromEntries(DOCUMENT_FIELDS.map((k) => [k, row[k]])) as unknown as RecipeDocument);

export interface Original {
  row: Row;
  author: string;
}

export function recipeView(
  row: Row,
  viewerId: string | null,
  author: string,
  /** Undefined when not an adaptation; null when the original is gone or may not be shown. */
  original: Original | null | undefined,
): z.infer<typeof Recipe> {
  return {
    id: row.id,
    ...documentOf(row),
    author: { name: author },
    visibility: row.visibility,
    version: row.version,
    isOwner: row.ownerUserId === viewerId,
    isBasedOn:
      original === undefined
        ? null
        : { recipe: original && { id: original.row.id, name: original.row.name, author: { name: original.author } } },
    dateCreated: row.dateCreated.toISOString(),
    dateModified: row.dateModified.toISOString(),
    datePublished: row.datePublished?.toISOString() ?? null,
  };
}

export const summaryView = (row: Row): z.infer<typeof RecipeSummary> => ({
  id: row.id,
  name: row.name,
  image: row.image,
  visibility: row.visibility,
  // The author's total, else prep plus cook.
  totalTime: totalTime(row),
  suitableForDiet: row.suitableForDiet,
  allergens: row.allergens,
  dateModified: row.dateModified.toISOString(),
});

export const versionSummaryView = (v: repo.VersionListRow): z.infer<typeof RecipeVersionSummary> => ({
  version: v.version,
  editor: v.editorName === null ? null : { name: v.editorName },
  dateCreated: v.dateCreated.toISOString(),
  changedFields: v.changedFields,
});

export const versionView = (v: repo.VersionListRow): z.infer<typeof RecipeVersion> => ({
  ...versionSummaryView(v),
  document: withPhotoFields(v.snapshot.document),
});
