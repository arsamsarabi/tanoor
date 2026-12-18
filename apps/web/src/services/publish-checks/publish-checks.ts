// What a recipe still lacks before it reads well in public. Advice only: nothing here ever stops a cook
// from sharing, and it never forces anything social.
import { sourceUrl } from '@tanoor/core/import';

export type PublishCheckId = 'cover' | 'description' | 'credit';

export interface PublishCheck {
  readonly id: PublishCheckId;
  /** False means the cook may want to fix it first. */
  readonly ok: boolean;
  /** For the credit line: the site an imported recipe names, so the cook sees what readers will. */
  readonly host?: string;
}

interface Checked {
  readonly image: string | null;
  readonly description: string | null;
  readonly isBasedOn: unknown;
  readonly isBasedOnUrl: string | null;
}

/** Cover and description are the two things a link preview and Explore card show. The credit is always fine; it says what readers will see. */
export function publishChecks(recipe: Checked): readonly PublishCheck[] {
  const href = recipe.isBasedOnUrl && sourceUrl(recipe.isBasedOnUrl);
  return [
    { id: 'cover', ok: Boolean(recipe.image) },
    { id: 'description', ok: Boolean(recipe.description?.trim()) },
    { id: 'credit', ok: true, ...(href && !recipe.isBasedOn ? { host: new URL(href).hostname } : {}) },
  ];
}
