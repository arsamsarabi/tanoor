// Maps recipe rows to the API's response shapes. Who may see the original is decided by the caller
// (canLinkOriginal); this only shapes what it is given.
import type { z } from '@hono/zod-openapi';
import { DOCUMENT_FIELDS, type RecipeDocument, withPhotoFields } from '@tanoor/core/recipes';
import type { repo } from '@tanoor/db';
import type { Recipe, RecipeVersion, RecipeVersionSummary } from './schemas';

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
  author: { name: string; handle: string | null },
  /** Undefined when not an adaptation; null when the original is gone or may not be shown. */
  original: Original | null | undefined,
): z.infer<typeof Recipe> {
  return {
    id: row.id,
    ...documentOf(row),
    author,
    isBasedOnUrl: row.isBasedOnUrl,
    // Review state is the owner's business.
    unverifiedFields: row.ownerUserId === viewerId ? row.unverifiedFields : [],
    unparsedIngredientIds: row.ownerUserId === viewerId ? row.unparsedIngredientIds : [],
    visibility: row.visibility,
    version: row.version,
    isOwner: row.ownerUserId === viewerId,
    // Only its owner sees how often it was read.
    viewCount: row.ownerUserId === viewerId ? row.viewCount : null,
    hidden: row.hiddenAt !== null,
    isBasedOn:
      original === undefined
        ? null
        : { recipe: original && { id: original.row.id, name: original.row.name, author: { name: original.author } } },
    dateCreated: row.dateCreated.toISOString(),
    dateModified: row.dateModified.toISOString(),
    datePublished: row.datePublished?.toISOString() ?? null,
  };
}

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
