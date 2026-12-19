# Export format (`tanoor-export`, version 1)

What **Export my recipes** (Preferences, `GET /api/me/export`) downloads: one `tanoor-export-<date>.tar.gz` with your own recipes, photos, shopping lists and meal plan, readable without a Tanoor server. **Import** on the same page reads it back (below), so it is a contract.

The instance-wide admin backup (`tanoor-backup`, below) is a different archive for restoring a whole Tanoor, not for sharing recipes.

## Archive

A gzip-compressed ustar tar. Every name is a plain relative path (letters, digits, `.`, `_`, `-`; at most 100 bytes). Entries:

| Entry | What it is |
| --- | --- |
| `manifest.json` | First entry. Describes the bundle (below). |
| `recipes.json` | A JSON array, one object per recipe. |
| `shopping-lists.json` | A JSON array of your shopping lists and your pantry (schema.org `ItemList`): `{ name, kind, dateCreated, itemListElement: [{ name, quantity, unitText, checked }] }`. `kind` is `list` or `pantry` (our extension: schema.org has no term for what you already have). A pantry's items also carry `expires` (`YYYY-MM-DD` or `null`), `location` (`fridge`, `freezer`, `cupboard`, the cook's own words, or `null`), `description` (notes, or `null`) and `image` (a media id listed in the manifest, its file in `media/`, or `null`), whoever in the household took the photo. `quantity` is `{ value, maxValue? }` or `null`. |
| `meal-plan.json` | A JSON array of the meals on your own plan, by day and time: `{ id, identifier, startDate, startTime, mealSlot, name, recipeId, recipeYield, description, dateCreated, dateModified }`. `id` and `identifier` are as for recipes, and optional. Names follow schema.org `Event`; `mealSlot` (`breakfast`, `lunch`, `snack`, `dinner`) is Tanoor's own. `recipeId` is `null` for a meal written as text, and for another cook's recipe you can't be given a link to. Household plans are not included. |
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
    { "id": "<assetId>", "identifier": "<assetId>", "file": "media/<assetId>.webp", "bytes": 48213, "sha256": "<hex>", "width": 1600, "height": 1200 }
  ]
}
```

`media[].sha256` and `bytes` are the checksum and size of the file in the bundle. `media[].identifier` (schema.org `identifier`, optional) is the id the photo had where it was first uploaded.

`households` lists the households you belong to, your role (`roleName`) in each, when you joined (`dateJoined`), and which of **your own** recipes (ids, `sharedRecipes`), collections (names, `sharedCollections`) and shopping lists (names, `sharedShoppingLists`) you shared with it. Lists and pantries others shared with you are not in `shopping-lists.json`; your own pantry, if shared, is named among `sharedShoppingLists`. Other members and what they shared are not in your export.

## `recipes.json`

Each recipe:

| Field | Meaning |
| --- | --- |
| `id` | The recipe's id on the instance it came from. |
| `identifier` | schema.org `identifier`, optional: the id the recipe had where it was first made. It equals `id` unless the recipe was itself imported. |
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

## The cookbook PDF is not an export

`GET /api/me/cookbook` makes a styled PDF to print or share. It is a one-way, human-readable rendering of recipes you can read (your own, a collection, or recipes others shared with you), not this format: nothing can be re-imported from it.

## What is never included

Other people's recipes, their notes and names (the author named in `isBasedOn` of your own adaptation excepted, a household member's included), editor ids, account ids and emails, sessions and passwords. A recipe shared with you stays its owner's and is not in your export; an adaptation you made of it is yours and is.

## Version policy

`formatVersion` rises only for a breaking change (a field removed or its meaning changed). New optional fields are added without a bump, so readers ignore unknown fields and refuse a `formatVersion` they do not know.

## Re-import

`POST /api/me/import` (Preferences, **Import**) takes this archive as an `application/gzip` body and writes it into the signed-in account. `?updateChanged=true` also updates recipes that changed. The response lists what was added, updated and skipped, with the reason.

- **Already here:** you own a recipe whose id or `identifier` matches the file's `id` or `identifier`. Another account's recipe is never matched or changed.
- **Identical** content (`document`, photos compared by `identifier`) is always skipped. **Changed** content is skipped and listed, or, with the option, saved as a new version of your recipe; its visibility, filing and notes stay as they are. There is never a second copy, also when the same file is imported twice elsewhere.
- **A new recipe** is Private, keeps its dates and version history, and gets its category, tags, collections and cooking note by name. A recipe that breaks the rules of a save is listed and left out.
- **Photos** go through the normal upload pipeline (re-encoded, variants made); only those of recipes being added or updated are uploaded. Photos only an earlier version used are not in the bundle, so that history comes back without them.
- **Shopping lists** are added unless you already have a list of that name (ignoring case). Lists are never merged. The pantry (`kind: "pantry"`) comes back as your pantry with each item's amount, date, place, notes and photo (a repeated bare name once), and only when yours is empty or missing; an entry without `kind` is a list.
- **Meals** go back onto your own plan, never a household's, and none is changed. A meal is already there when your plan, or a household plan of yours, holds its `id` or `identifier`; without them, when your plan has the same day, time, slot and name. It is linked to the recipe this import added or found, else to one you can read with that id, else it keeps its name only. A day holds 20 meals and a plan 5,000; meals that don't fit are listed.
- **Not restored:** the link to the recipe an adaptation was based on (`isBasedOn`; `isBasedOnUrl` is kept), favourites, preferences, households and their plans, sharing and meal times.
- **The archive** is checked whole before anything is written: format and version, only listed files (other `.json` files at the root are ignored), sizes and `media[].sha256`. Limits: 1 GiB upload, 2 GiB unpacked, 5,000 recipes, 10,000 meals in the file.
- Read `document`, not `jsonLd`.

## Instance backup (`tanoor-backup`, version 1)

`GET /api/admin/backup` (admin only) and `POST /api/admin/restore`. A gzip tar with `manifest.json` first (`format: "tanoor-backup"`, `formatVersion`, `createdAt`, `appVersion`, `schemaMigrations`, per-table `rows` and `sha256`, and every photo file's `key`, `bytes` and `sha256`), `data/<table>.json` for `users`, `accounts`, `instance_settings`, `user_preferences`, `categories`, `tags`, `collections`, `recipes`, `recipe_versions`, `recipe_tags`, `collection_recipes`, `recipe_favourites`, `recipe_reports`, `media_assets`, `media_variants`, `cooking_notes`, `recipe_imports`, `households`, `household_members`, `shopping_lists`, `shopping_list_items`, `resource_grants`, `meal_plan_entries`, `meal_plan_settings`, `meal_plan_caldav` and `calendar_settings`, and `media/<storageKey>` for every stored photo file. Sessions, verification tokens, invites (instance and household), calendar app passwords and feed links are not saved, and neither is `recipes.search_vector`, which the database generates.

A backup restores only into a Tanoor with the same number of database migrations (the same version); otherwise the restore is refused with `409` naming both counts. The archive holds every password hash and all private recipes and is not encrypted: store it like a password file, or encrypt it yourself.

A backup fails (rather than skipping) if a photo file that the database lists is missing from storage, and a restore is refused if any photo row has no file in the archive. Restore adds the archive's photo files but does not delete files the restored database no longer lists: the media storage port cannot list its files, so those stay on disk unused.
