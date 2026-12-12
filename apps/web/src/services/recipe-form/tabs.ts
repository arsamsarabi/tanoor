// Which editor tab holds a field, so a failed save can open the tab with the first error.

/** The editor's form tabs, in page order. Preview has no fields, so it isn't one of them. */
export const EDITOR_TABS = ['basics', 'ingredients', 'method', 'details', 'photos'] as const;
export type EditorTab = (typeof EDITOR_TABS)[number];

const BASICS = new Set([
  'name',
  'description',
  'recipeYield',
  'prepTime',
  'cookTime',
  'totalTime',
  'recipeCuisine',
  'difficulty',
]);

/** The tab for a field error's path, such as `recipeIngredient.<id>.quantity` → ingredients. */
export function tabOf(field: string): EditorTab {
  const root = field.split('.')[0] ?? '';
  if (root === 'recipeIngredient') return 'ingredients';
  if (root === 'recipeInstructions') return 'method';
  if (root === 'image' || root === 'gallery') return 'photos';
  return BASICS.has(root) ? 'basics' : 'details';
}
