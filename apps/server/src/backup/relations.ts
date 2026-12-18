// Checks across tables that a single table's schema cannot see. Everything here runs before a restore
// changes anything, so the database never has to refuse a half-applied backup.
import { ValidationError } from '@tanoor/core/errors';
import type { repo } from '@tanoor/db';

const fail = (message: string): never => {
  throw new ValidationError(`This backup is inconsistent: ${message}`);
};

const ids = (rows: Record<string, unknown>[], key: string): Set<unknown> => new Set(rows.map((r) => r[key]));

/** `rows[key]` must name a member of `target` (a null stays allowed when `nullable`). */
function refers(
  what: string,
  rows: Record<string, unknown>[],
  key: string,
  target: Set<unknown>,
  nullable = false,
): void {
  for (const r of rows) {
    const v = r[key];
    if (v === null && nullable) continue;
    if (!target.has(v)) fail(`${what}: ${key} is not in the backup`);
  }
}

function unique(what: string, rows: Record<string, unknown>[], key: string): void {
  if (ids(rows, key).size !== rows.length) fail(`${what} repeats a ${key}`);
}

/** `mediaKeys` are the photo files the archive carries; each must be one a variant row names. */
export function checkRelations(t: repo.BackupRows, mediaKeys: readonly string[]): void {
  if (t.instance_settings.length !== 1) fail('it needs exactly one instance settings row');
  if (!t.users.some((u) => u.role === 'admin')) fail('it has no admin account');
  unique('users', t.users, 'id');
  unique('users', t.users, 'email');
  unique('recipes', t.recipes, 'id');
  unique('media assets', t.media_assets, 'id');
  unique('recipe versions', t.recipe_versions, 'id');
  unique('user preferences', t.user_preferences, 'userId');

  const users = ids(t.users, 'id');
  const recipes = ids(t.recipes, 'id');
  const assets = ids(t.media_assets, 'id');
  const categories = ids(t.categories, 'id');
  const tags = ids(t.tags, 'id');
  const collections = ids(t.collections, 'id');
  refers('a category', t.categories, 'ownerUserId', users);
  refers('a tag', t.tags, 'ownerUserId', users);
  refers('a collection', t.collections, 'ownerUserId', users);
  refers('a recipe', t.recipes, 'categoryId', categories, true);
  refers('a recipe tag', t.recipe_tags, 'recipeId', recipes);
  refers('a recipe tag', t.recipe_tags, 'tagId', tags);
  refers('a collection entry', t.collection_recipes, 'collectionId', collections);
  refers('a collection entry', t.collection_recipes, 'recipeId', recipes);
  refers('a favourite', t.recipe_favourites, 'userId', users);
  refers('a favourite', t.recipe_favourites, 'recipeId', recipes);
  refers('an account', t.accounts, 'userId', users);
  refers('a preference row', t.user_preferences, 'userId', users);
  refers('a recipe', t.recipes, 'ownerUserId', users);
  refers('a recipe version', t.recipe_versions, 'recipeId', recipes);
  refers('a recipe version', t.recipe_versions, 'editorUserId', users, true);
  refers('a photo', t.media_assets, 'ownerUserId', users);
  refers('a photo', t.media_assets, 'recipeId', recipes, true);
  refers('a photo file', t.media_variants, 'assetId', assets);
  refers('a cooking note', t.cooking_notes, 'userId', users);
  refers('a cooking note', t.cooking_notes, 'recipeId', recipes);

  refers('an import', t.recipe_imports, 'ownerUserId', users);
  refers('an import', t.recipe_imports, 'recipeId', recipes, true);

  const households = ids(t.households, 'id');
  unique('households', t.households, 'id');
  refers('a household member', t.household_members, 'householdId', households);
  refers('a household member', t.household_members, 'userId', users);
  refers('a shared item', t.resource_grants, 'householdId', households);
  refers('a shared item', t.resource_grants, 'recipeId', recipes, true);
  refers('a shared item', t.resource_grants, 'collectionId', collections, true);
  unique('shopping lists', t.shopping_lists, 'id');
  const pantries = t.shopping_lists.filter((l) => l.kind === 'pantry');
  unique('pantries', pantries, 'ownerUserId');
  refers('a shopping list', t.shopping_lists, 'ownerUserId', users);
  refers('a shopping list item', t.shopping_list_items, 'listId', ids(t.shopping_lists, 'id'));
  refers('a pantry photo', t.shopping_list_items, 'image', assets, true);
  refers('a shared item', t.resource_grants, 'shoppingListId', ids(t.shopping_lists, 'id'), true);

  refers('a planned meal', t.meal_plan_entries, 'ownerUserId', users, true);
  refers('a planned meal', t.meal_plan_entries, 'householdId', households, true);
  refers('a planned meal', t.meal_plan_entries, 'createdByUserId', users, true);
  refers('a planned meal', t.meal_plan_entries, 'recipeId', recipes, true);
  refers('a meal setting', t.meal_plan_settings, 'userId', users);
  refers('a calendar event', t.meal_plan_caldav, 'entryId', ids(t.meal_plan_entries, 'id'));
  refers('a time zone', t.calendar_settings, 'userId', users);
  refers('a follow', t.user_follows, 'userId', users);
  refers('a follow', t.user_follows, 'followsUserId', users);
  refers('a block', t.user_blocks, 'userId', users);
  refers('a block', t.user_blocks, 'blocksUserId', users);
  const comments = ids(t.recipe_comments, 'id');
  unique('comments', t.recipe_comments, 'id');
  refers('a comment', t.recipe_comments, 'recipeId', recipes);
  refers('a comment', t.recipe_comments, 'authorUserId', users);
  refers('a comment', t.recipe_comments, 'parentCommentId', comments, true);
  refers('a comment vote', t.comment_votes, 'commentId', comments);
  refers('a comment vote', t.comment_votes, 'userId', users);
  refers('a recipe vote', t.recipe_votes, 'recipeId', recipes);
  refers('a recipe vote', t.recipe_votes, 'userId', users);
  const reviews = ids(t.recipe_reviews, 'id');
  unique('reviews', t.recipe_reviews, 'id');
  refers('a review', t.recipe_reviews, 'recipeId', recipes);
  refers('a review report', t.review_reports, 'reviewId', reviews);
  refers('a review report', t.review_reports, 'reporterUserId', users);
  refers('a review', t.recipe_reviews, 'authorUserId', users);
  refers('a comment report', t.comment_reports, 'commentId', comments);
  refers('a comment report', t.comment_reports, 'reporterUserId', users);

  const variantKeys = new Set(t.media_variants.map((v) => v.storageKey));
  if (variantKeys.size !== t.media_variants.length) fail('two photo files share one storage key');
  for (const key of mediaKeys) if (!variantKeys.has(key)) fail(`the file ${key} belongs to no photo`);
}
