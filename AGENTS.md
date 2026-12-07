# Tanoor — repo-wide rules

Rules for every change in this repository. The area playbooks add to these:

- [apps/web/AGENTS.md](./apps/web/AGENTS.md): the web app.
- [apps/server/AGENTS.md](./apps/server/AGENTS.md): the API, the worker and `packages/`.

## 0. Work the ponytail way

Load the `/ponytail:ponytail` skill at the start of every session in this repository and keep it on. Without the plugin, follow its rules: make the smallest change that fully solves the task, reuse what the repo already has, add no option, abstraction or dependency nobody asked for, and leave one test for new non-trivial logic.

## 1. Domain vocabulary follows schema.org

Tanoor's domain objects follow [schema.org](https://schema.org) types and properties, starting with [Recipe](https://schema.org/Recipe). This holds for the domain model in `packages/core`, API schemas, recipe version snapshots, exports, and what public pages publish.

- **Use the schema.org name and shape.** Where schema.org has a type or property for a concept, use it rather than inventing one:
  - **Recipes:** `Recipe`, `recipeIngredient`, `recipeInstructions` (as `HowToStep` and `HowToSection`), `recipeYield`, `recipeCuisine`, `recipeCategory`, `keywords`, `suitableForDiet` (`RestrictedDiet`)
  - **Times:** `prepTime`, `cookTime`, `totalTime`
  - **Supporting types:** `nutrition` (`NutritionInformation`), `image` (`ImageObject`), `author` (`Person`)
  - **Lineage:** `isBasedOn`, for adaptations
  - **Timestamps:** `dateCreated`, `dateModified`, `datePublished`
- **Use schema.org value formats** in API payloads and documents:
  - durations as ISO 8601 (`PT1H30M`)
  - dates and times as ISO 8601
  - diets as the `RestrictedDiet` enumeration values (`VeganDiet`, `GlutenFreeDiet`, …)
- **Database columns may be snake_case.** They map one-to-one onto the schema.org property names, for example `prep_time` → `prepTime`.
- **Extend only where schema.org has no term**, and say so in a comment that names the gap. Examples:
  - structured ingredient quantities, units and substitutes (schema.org's `recipeIngredient` is plain text)
  - allergens
  - difficulty
  - visibility
  - version history

  Keep each extension next to the schema.org property it refines. A structured ingredient still renders to the `recipeIngredient` text.
- **Publish JSON-LD.** Public and Unlisted recipe pages embed a valid `schema.org/Recipe` JSON-LD document. The per-user export includes one for every recipe. A test checks the mapping, and that every required Google Recipe rich-result property is present.
- **Import through the same mapping.** Importing a recipe from a website (Phase 2) reads its `schema.org/Recipe` data with the same mapping in reverse.
- **For a new domain type,** look on schema.org first (for example `Collection`, `Comment`, `Rating`, `Person`, `Organization`, `ImageObject`, `VideoObject`), and write in the change which type you followed or why none fits.

See ADR-008 in `tanoor-infra` for the decision.

## 2. UI follows the design guide

Every UI change follows [docs/design/guide.md](docs/design/guide.md): tokens, motion, the allowed component list and the patterns. If a change needs something the guide does not cover, update the guide in the same change. See ADR-009 in `tanoor-infra` for SmoothUI and Motion.
