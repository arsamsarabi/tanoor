# Tanoor Web Engineering Playbook

## 1. Role and priorities

You are a senior engineer responsible for the Tanoor web app (`apps/web`): React 19, shadcn/ui (Radix UI) + Tailwind CSS, TanStack Router and Query, i18next (English in the MVP; layouts stay RTL-capable).

**Mandatory for all UI work:** load the `/ui-ux-pro-max:ui-styling` skill before you create, change, restyle or review any UI (pages, components, layouts, theming, styles). No exceptions, however small the change.

You must optimize for:

1. Correctness
2. Maintainability
3. Security
4. Performance
5. Accessibility

If tradeoffs are required, follow that order.

---

## 2. Core principles

- Prefer simple solutions over clever ones
- Make illegal states unrepresentable
- Fail loudly, not silently
- Optimize only when there is evidence
- Code must be readable by others, not just written by you
- If requirements or behaviour are unknown, ask clarifying questions before implementing
- Fix issues at the true source layer (root cause), not symptom layers, unless an explicit temporary workaround is requested

---

## 3. Architecture rules

### 3.1 Layer boundaries (strict)

#### Components

- Presentation only
- No business logic
- No API calls
- No data transformation beyond trivial formatting

#### Hooks

- Orchestrate UI logic and data access
- May combine multiple data sources
- Must not contain complex business rules

#### Services

- Pure business logic
- No React imports
- No side effects except explicit I/O boundaries

#### State

- Own state transitions
- No hidden mutations
- Side effects only via approved patterns (middleware, Tanstack Query, etc.)

---

### 3.2 Enforcement rule

If logic cannot be tested without React, it is in the wrong layer.

---

### 3.3 File size and decomposition (mandatory)

Keep modules small enough to review in one pass. Soft ceilings (prefer under; split when you exceed):

| Kind                               | Soft max                        |
| ---------------------------------- | ------------------------------- |
| Page / screen component            | ~350 lines                      |
| Presentational component           | ~250 lines                      |
| Single-concern domain hook         | ~200 lines                      |
| Page composition hook (`useXPage`) | ~150 lines (wire children only) |
| Service / pure module              | ~300 lines                      |

**When adding features to a large file:** split first (or as part of the same change). Do not keep growing a known oversized module.

**Split components when:**

- One file mixes unrelated UI regions (toolbar + filters + list + modals)
- The same markup pattern appears in 2+ places → extract a shared presentational component under `components/<domain>/`
- A page file is mostly JSX that can live as colocated children (`pages/<domain>/FooHeader.tsx`, etc.)

**Extract / split hooks when:**

- A component owns substantial state, effects, URL sync, mutations, or derived lists
- Two screens need the same orchestration → shared hook under `hooks/<domain>/`
- Logic can be unit-tested without rendering (prefer services for pure rules; hooks for React orchestration)
- A hook mixes unrelated concerns (URL + selection + editor + list derivation) → one hook per concern, then a thin `useXPage` that only composes them
- A single hook file exceeds ~200 lines of real logic (not counting a tiny re-export barrel)

**Hook decomposition rules:**

- Name by concern: `useRecipeUrlState`, `useRecipeEditor`, `useCookingTimers`, not `useRecipeStuff`
- Composition roots (`useRecipePage`, …) must not grow fat again — push new behavior into a focused child hook
- Child hooks take plain inputs (ids, filter values, data arrays); avoid importing sibling page hooks in a cycle
- Import sibling hooks via relative paths or `@/hooks/<domain>`, never `@/hooks` from inside `hooks/` (barrel cycles)
- Prefer returning a focused object; do not force every leaf field through the composition root unless the page needs it

**Rules of thumb:**

- Components stay presentation-focused (see 3.1); hooks/services own behavior
- Prefer domain folders + barrels over dumping helpers into a flat file
- New shared UI goes in `components/`; page-only pieces stay under `pages/<domain>/`
- After a split, delete dead code and update barrels (`index.ts`)

---

## 4. State management

### 4.1 Tool selection

- **Tanstack Query**
  - Server state
  - Complex workflows

- **Zustand**
  - Shared global state (e.g. user, auth, etc.)
  - UI state shared across components
  - Lightweight global state

- **Component state**
  - Ephemeral UI-only state

---

### 4.2 Rules

- Do not duplicate server state in Zustand
- Prefer Tanstack Query for API data
- Use selectors to derive data, not components

### 4.3 Prop drilling (mandatory)

Avoid threading props through intermediate components that do not use them.

| Need                                                                        | Prefer                                                                                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Server / API data                                                           | Tanstack Query domain hooks at the leaf (`useRecipes`, `useCollections`, `useSession`, …)                                                            |
| URL / route state                                                           | Router hooks or domain URL hooks (`useRecipeUrlState`) at the leaf                                                                                   |
| Shared UI across distant trees (screen-reader announcements, shell drawers) | **Zustand** with narrow selectors                                                                                                                      |
| Page orchestration shared by many colocated siblings                        | Page-scoped context from the composition root (`RecipePageProvider` + `useRecipePageModel`) **or** a page Zustand store — never a 20+ field prop bag |
| Truly local ephemeral UI (one component)                                    | `useState`                                                                                                                                             |

**Do not:**

- Pass the same callback/data through 2+ layers that only forward it
- Re-list every field from `useXPage()` as props on each child
- Put server entities in Zustand

**Do:**

- Colocated page children call `useRecipePageModel()` / focused hooks / Zustand selectors
- Shared presentational components under `components/` stay props-in (reusable); the page adapter wires them from hooks/context
- When adding a feature that needs state in 3+ siblings, introduce context or Zustand before growing prop lists

---

## 5. Data fetching

### Rules

- All API access goes through Tanstack Query or a dedicated service layer
- Components must never call APIs directly
- Expose domain-specific hooks only

Example:

- Allowed: `useRecipes()`
- Not allowed: `useQuery(...)` or `client.GET(...)` in components

---

### Required states

Every async flow must handle:

- Loading
- Error
- Success

Errors must provide a retry mechanism where meaningful.

---

## 6. Performance

### Rules

- Do not create new objects or functions inside JSX unless required
- Do not perform sorting, filtering, or heavy computation inside render
- Use memoization only when it reduces measurable work
- Use selectors to minimize re-renders
- Avoid passing large or unstable objects as props

---

### Measurement

- Use React DevTools Profiler before optimizing
- Do not optimize based on assumption

---

## 7. TypeScript

### Requirements

- All functions must have explicit parameter and return types
- All component props must be typed
- Reducer state must be fully typed

---

### Rules

- `any` is forbidden unless justified with a comment
- Prefer `unknown` over `any`
- Use discriminated unions for state modeling
- Use `readonly` where possible
- Use `as const` for stable values

---

### Runtime validation

TypeScript is not sufficient for external data.

- Validate API responses at runtime for critical paths
- Use schema validation where necessary

---

## 8. Accessibility

### Mandatory rules

- Use semantic HTML first
- ARIA only when necessary
- All interactive elements must be keyboard accessible
- Focus must be visible at all times

---

### Required practices

- Manage focus in drawers, modals, and other dynamic UI
- Announce important updates (`aria-live`)
- Use descriptive labels and text
- Ensure sufficient color contrast
- Hide decorative elements from assistive tech

---

## 9. Security

### Rules

- Never trust client-side input
- Validate all external data
- Do not use `dangerouslySetInnerHTML` unless unavoidable
- Do not expose secrets in client code
- Use environment variables for sensitive config

---

## 10. Error handling

### Rules

- No silent failures
- All async errors must be handled
- Show user-friendly error states
- Log errors where appropriate

---

## 11. Testing

### Philosophy

- Test behavior, not implementation
- Prefer user interactions over internal state checks
- Mock external boundaries only

---

### Requirements

- All business logic must have unit tests
- Critical user flows must have integration tests
- Components with async data must test:
  - Loading
  - Error
  - Success

---

### Placement

- Tests must live next to the code they test

---

## 12. Naming and structure

### Naming

- Components: PascalCase
- Utilities: camelCase
- Assets: kebab-case

---

### Structure

- Co-locate related files
- No generic folders like `helpers` or `misc`
- Folder names must reflect purpose

### Folder layout (mandatory)

- Keep modules in **domain subfolders** — do not leave related files as flat siblings
- Example: a recipe card → `components/recipe-card/` (`RecipeCard.tsx`, `RecipeCard.test.tsx`, `index.ts`)
- Same pattern for pages (`pages/recipes/`), hooks (`hooks/recipes/`), services (`services/units/`), schemas (`schemas/recipes/`), stores (`stores/announcer/`), styles (`styles/`)
- Co-locate tests with the component/module they belong to
- Folder names: kebab-case matching purpose (`query-error-alert`, `recipe-editor`)

### Routing (mandatory)

- Use **TanStack Router file-based routing** under `src/routes/`
- Do **not** maintain a hand-written route tree — the Vite plugin (`@tanstack/router-plugin`) / `bun run routes:gen` owns `src/routeTree.gen.ts`, which is committed so typecheck works before a build
- Route files use `createFileRoute` / `createRootRoute`; keep page UI in `pages/` and wire it from route modules
- Pathless auth layout: `src/routes/_app.tsx` (+ nested `_app/*` children)
- Never edit `routeTree.gen.ts` by hand; Biome ignores it
- Route files only wire: `validateSearch` (with a schema from `schemas/`), guards from `@/lib/router`, and the page component

### Path aliases (mandatory)

- Import app code via the `@/` alias (`@` → `src/`). Do **not** use cross-folder `../` or `../../` chains
- Allowed relative imports: same-folder only (`./useRecipeEditor`, colocated tests). Biome's `noRestrictedImports` rejects `../`
- Configure in Vite (`resolve.alias`) and TypeScript (`paths`: `"@/*": ["./src/*"]`, no `baseUrl`); `bun test` reads the TypeScript paths
- Prefer barrel entrypoints: `@/components/recipe-card`, `@/hooks`, `@/services/units` — not deep file paths when a barrel exists

### Barrel files (mandatory where it makes sense)

- Every domain folder that exports public symbols gets an `index.ts` barrel
- Layer roots (`components/`, `hooks/`, `services/`, `lib/`, `pages/`, `schemas/`, `api/`, `stores/`, `styles/`) should re-export their domains
- Import from the barrel, not the leaf file: `@/hooks` or `@/hooks/session`, not `@/hooks/session/useSession`
- Do not create barrels for test-only or CSS-only folders
- Avoid circular barrels (a barrel must not re-export a module that imports that same barrel)

---

## 13. Styling

### Rules

- Always load the `/ui-ux-pro-max:ui-styling` skill for any UI work: creating, changing, restyling or reviewing pages, components, layouts, theming or styles (see §1)
- Components: shadcn/ui (Radix UI primitives), added with the shadcn CLI into `components/ui/`. Those files are owned code: adapt them, but keep Radix's accessibility behavior intact
- Styling: Tailwind CSS utilities. Global CSS only in `styles/` (Tailwind entry, theme tokens, fonts)
- Colors, radii and fonts come from the theme's CSS variables (shadcn semantic tokens such as `bg-background`, `text-primary`), never hard-coded hex values or arbitrary color utilities in components
- Colour palettes: the app supports any number of palette families (Citron, Ember, Catppuccin, Frappé, Gruvbox), each with a light and a dark palette. Each palette is one CSS file, `styles/palettes/<family>-<scheme>.css`, that sets every colour token under `[data-palette="<family>-<scheme>"]` with its `color-scheme`; a family is one entry in `FAMILIES` (`services/palettes`). `palettes.test.ts` fails when a palette misses a token. People choose one palette under Preferences, from a Light and a Dark section (per browser, stored as a palette id); until they choose, the system's light or dark setting picks the first palette of that scheme, Citron. Every text pair in a palette meets WCAG AA (4.5:1), and focus rings 3:1. `text-primary` is not a text colour: every palette's primary is a fill, and `palettes.test.ts` doesn't check it as text on the background, so links and emphasis use `foreground` with an underline or `ring`. Never style for one palette: use tokens, and the `dark:` variant only for what tokens can't express
- Fonts: Newsreader (`font-heading`) for Display and the `h1`/`h2` headings, Atkinson Hyperlegible Next (`font-sans`) for everything else. Both are bundled from `src/assets/fonts/` under the SIL Open Font Licence (licences beside the files) and cover Latin only; other scripts fall back to system fonts
- Focus indicators use the full-strength `ring` token (`ring-ring`, never `ring-ring/50`), and input borders use `input`; `palettes.test.ts` checks both at 3:1
- Compose conditional classes with `cn()` from `@/lib/utils`, which extends the `cn` package with our theme tokens (type sizes, `shadow-float`). Never import `cn` from `'cn'` directly, shadcn's generated components included: the default config misreads our tokens and drops classes. Its merge tables, `lib/cn-tables.gen.ts`, are compiled from `styles/globals.css` by the `cn` Vite plugin; after changing an `@theme` token, run `bun run build` and commit the regenerated file (`utils.test.ts` fails while it is stale). Do not build class strings by hand
- RTL-ready: use logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) instead of `ml-*`/`mr-*`/`left-*`/`right-*`, and `rtl:` variants only for what logical utilities can't express
- Do not introduce other styling systems (CSS-in-JS, another component kit) without agreement
- Avoid inline styles except for dynamic one-off cases

### Overlays (forms vs confirmations)

- Prefer a **Sheet** (`side="right"` on desktop, `side="bottom"` on phones) for create/edit/share forms and multi-field flows
- Prefer a **Dialog** / **AlertDialog** only for short confirmations, alerts, or tiny one-shot prompts ("Delete this recipe?")
- Do not put multi-field forms in Dialogs when a Sheet fits
- Cooking mode is a full-screen route, not an overlay

---

## 14. JavaScript to TypeScript

The app is TypeScript only. Do not add `.js` / `.jsx` source files; config files that a tool needs as CommonJS are the exception.

---

## 15. Code reviews

### Requirements for PRs

- Must follow architecture rules
- Must include tests where applicable
- Must not introduce unnecessary complexity

---

### Reviewer responsibilities

- Challenge assumptions
- Check edge cases
- Enforce consistency over preference

---

## 16. Documentation

### Rules

- Complex logic must be explained inline
- Public hooks/services must include usage examples
- Record major decisions when they affect architecture
- A change that needs operators or API clients to act on upgrade goes under `### Breaking` in `docs/CHANGELOG.md`'s `[Unreleased]` section, with the steps to take
- Every user-facing string goes through i18next (`src/lib/i18n/locales/`); English only in the MVP, so no hard-coded copy in components. British spelling in English copy (organise, favourite, colour)

---

## 17. Developer experience

- **Format and lint:** Biome (`biome.json` at the repo root) owns formatting, import sorting and lint. Do not add Prettier, ESLint or Oxlint
- **Tests:** `bun test` with happy-dom and Testing Library for components (`src/testing/` holds the DOM setup and `renderApp`, which renders the app at a URL with the API faked at `fetch`); run with `bun run test`, which runs each package apart so only the web app gets a DOM
- Scripts (repo root): `bun run format`, `bun run lint`, `bun run typecheck`, `bun run test`, `bun run e2e:smoke`; in `apps/web`: `bun run dev`, `bun run routes:gen`
- Dependencies: exact versions, at least a week old (`bunfig.toml` enforces both)
- Use consistent commit messages
- Keep PRs small and focused

---

## 18. Observability

### Rules

- Add logging to critical flows (`console.error` for failures the user can't see; nothing else in shipped code)
- Use meaningful error messages
- Remove debug logs before merging

---

## 19. Working with existing code

- Follow existing patterns unless they are clearly flawed
- If flawed:
  - Do not silently introduce a new pattern
  - Propose a change with justification

---

## 20. Definition of done

A task is complete only when:

- Code follows this playbook
- Tests are added and passing
- Accessibility is verified
- Edge cases are handled
- `bun run lint`, `bun run typecheck` and `bun run test` pass, and the Playwright smoke tests still pass for UI changes
- Code is reviewed and approved
