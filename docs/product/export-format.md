# Export format (`tanoor-export`, version 1)

What **Export my recipes** (Preferences, `GET /api/me/export`) downloads: one `tanoor-export-<date>.tar.gz` with your own recipes, photos, shopping lists and meal plan, readable without a Tanoor server. A future import (Phase 4) reads this format, so it is a contract.

The instance-wide admin backup (`tanoor-backup`, below) is a different archive for restoring a whole Tanoor, not for sharing recipes.

## Archive

A gzip-compressed ustar tar. Every name is a plain relative path (letters, digits, `.`, `_`, `-`; at most 100 bytes). Entries:

| Entry | What it is |
| --- | --- |
| `manifest.json` | First entry. Describes the bundle (below). |
| `recipes.json` | A JSON array, one object per recipe. |
| `shopping-lists.json` | A JSON array of your shopping lists (schema.org `ItemList`): `{ name, dateCreated, itemListElement: [{ name, quantity, unitText, checked }] }`. `quantity` is `{ value, maxValue? }` or `null`. |
| `meal-plan.json` | A JSON array of the meals on your own plan, by day and time: `{ startDate, startTime, mealSlot, name, recipeId, recipeYield, description, dateCreated, dateModified }`. Names follow schema.org `Event`; `mealSlot` (`breakfast`, `lunch`, `snack`, `dinner`) is Tanoor's own. `recipeId` is `null` for a meal written as text, and for another cook's recipe you can't be given a link to. Household plans are not included. |
| `media/<assetId>.webp` | The stored original of each photo the recipes use (EXIF already stripped). |

## `manifest.json`

```json
{
  "format": "tanoor-export",
  "formatVersion": 1,
  "createdAt": "2026-12-12T10:00:00.000Z",
  "generator": "tanoor 1.2.0",
  "owner": { "name": "Ann" },
  "recipes": 12,
  "preferences": { "suitableForDiet": ["VeganDiet"], "allergens": ["peanuts"] },
  "households": [
    { "name": "Home", "roleName": "owner", "dateJoined": "2026-12-13T10:00:00.000Z", "sharedRecipes": ["<recipeId>"], "sharedCollections": ["Weeknights"], "sharedShoppingLists": ["Weekly"] }
  ],
  "media": [
    { "id": "<assetId>", "file": "media/<assetId>.webp", "bytes": 48213, "sha256": "<hex>", "width": 1600, "height": 1200 }
  ]
}
```

`media[].sha256` and `bytes` are the checksum and size of the file in the bundle.

`households` lists the households you belong to, your role (`roleName`) in each, when you joined (`dateJoined`), and which of **your own** recipes (ids, `sharedRecipes`), collections (names, `sharedCollections`) and shopping lists (names, `sharedShoppingLists`) you shared with it. Lists others shared with you are not in `shopping-lists.json`. Other members and what they shared are not in your export.

## `recipes.json`

Each recipe:

| Field | Meaning |
| --- | --- |
| `id` | The recipe's id on the instance it came from. |
| `document` | The Tanoor `RecipeDocument` exactly as stored: the lossless source for re-import. Photo fields (`image`, `gallery`, step `image`) hold media ids. |
| `jsonLd` | A `schema.org/Recipe` JSON-LD document built from `document`. Lossy (Tanoor's allergens, difficulty, notes and extra properties have no schema.org term). `image` URLs are bundle-relative, such as `media/<assetId>.webp`. |
| `visibility` | `private`, `unlisted` or `public`. |
| `version` | The recipe's current version number. |
| `dateCreated`, `dateModified`, `datePublished` | ISO 8601; `datePublished` is `null` unless the recipe was Public. |
| `isBasedOn` | `{ id, name, author, version }` for an adaptation whose original you may still see (Public, or yours); otherwise `null`. Never the id of a recipe you cannot read. |
| `isBasedOnUrl` | The web page or video the recipe was imported or typed in from, or `null`. `jsonLd.isBasedOn` names it when there is no original recipe to name. |
| `unverifiedFields` | `document` fields an import filled in that the owner has not yet checked. |
| `versions` | `[{ version, dateCreated, changedFields, document }]`: full snapshots, oldest first. Editor identities are left out. A version's photo ids resolve in the bundle only while the recipe still uses that photo. |
| `category` | The name of the category you filed the recipe under, or `null`. |
| `tags` | The names of your tags on it. |
| `collections` | The names of your collections that hold it. Categories, tags and collections are your own filing: names only, no ids, and nothing of anyone else's. |
| `cookingNote` | Your private cooking note on the recipe, or `null`. |
| `media` | The asset ids the recipe's current `document` uses that are in the bundle. |

## What is never included

Other people's recipes, their notes and names (the author named in `isBasedOn` of your own adaptation excepted, a household member's included), editor ids, account ids and emails, sessions and passwords. A recipe shared with you stays its owner's and is not in your export; an adaptation you made of it is yours and is.

## Version policy

`formatVersion` rises only for a breaking change (a field removed or its meaning changed). New optional fields are added without a bump, so readers ignore unknown fields and refuse a `formatVersion` they do not know.

## Re-import contract (Phase 4, E04)

- Read `document`, not `jsonLd`.
- Upload the `media/` files through the normal photo pipeline and map each old media id to the new id before saving.
- Use `id` and `version` to detect "already here" and apply the importer's own conflict policy.
- `isBasedOn.id` refers to the originating instance; it need not exist where the bundle is imported.
- Check `media[].sha256` before trusting a file.

## Instance backup (`tanoor-backup`, version 1)

`GET /api/admin/backup` (admin only) and `POST /api/admin/restore`. A gzip tar with `manifest.json` first (`format: "tanoor-backup"`, `formatVersion`, `createdAt`, `appVersion`, `schemaMigrations`, per-table `rows` and `sha256`, and every photo file's `key`, `bytes` and `sha256`), `data/<table>.json` for `users`, `accounts`, `instance_settings`, `user_preferences`, `categories`, `tags`, `collections`, `recipes`, `recipe_versions`, `recipe_tags`, `collection_recipes`, `recipe_favourites`, `recipe_reports`, `media_assets`, `media_variants`, `cooking_notes`, `recipe_imports`, `households`, `household_members`, `shopping_lists`, `shopping_list_items`, `resource_grants`, `meal_plan_entries` and `meal_plan_settings`, and `media/<storageKey>` for every stored photo file. Sessions, verification tokens and invites (instance and household) are not saved, and neither is `recipes.search_vector`, which the database generates.

A backup restores only into a Tanoor with the same number of database migrations (the same version); otherwise the restore is refused with `409` naming both counts. The archive holds every password hash and all private recipes and is not encrypted: store it like a password file, or encrypt it yourself.

A backup fails (rather than skipping) if a photo file that the database lists is missing from storage, and a restore is refused if any photo row has no file in the archive. Restore adds the archive's photo files but does not delete files the restored database no longer lists: the media storage port cannot list its files, so those stay on disk unused.
