# Tanoor design guide

How Tanoor looks, moves and reads. Every UI change follows this guide. If a change needs something the guide doesn't cover, update the guide in the same change.

The live reference is the `/styleguide` page. It renders every token and component below in the current palette. It is in every build so CI can check it against the production image, but nothing links to it and it sends `noindex`.

## Principles

- **Warm, calm, classy, refined.** Quiet surfaces and one accent, with editorial type. The food photo is the loudest thing on the page.
- **Readable while cooking.** Large step text, high contrast, and no layout shift while someone reads at arm's length.
- **Motion has a purpose.** It shows where something came from, confirms an action, or draws the eye to a change. It never loops for decoration.
- **Phone first.** Design at 375 px wide, then widen.
- **Accessible by default.** Text pairs meet WCAG AA, every control works from a keyboard, and nothing depends on motion or colour alone.

## Tokens

All tokens are CSS variables in `apps/web/src/styles/`. Components use the Tailwind names (`bg-primary`, `text-muted-foreground`), never raw hex.

### Colour: palette families

Tanoor ships palette families, each with a light and a dark palette in `styles/palettes/<family>-<scheme>.css`. People pick under Preferences, Appearance (per browser): one palette from a Light section and a Dark section, each listing the families in the same order, with a search field that filters them by family name. Until they choose, Tanoor follows the device's light or dark setting and shows the first palette of that section (Citron), which is the one checked. `palettes.test.ts` checks every text pair for AA contrast.

- **Citron** (the default): plum #46344E on a pale mauve-grey #F6F3F3 (near-black plum #1C141F when dark), bright yellow #FAED26 as the primary with plum text, slate #5A5560 and clay #9B786F as the quiet colours.
- **Ember**: built from the tanoor oven. Flatbread #F7F1E6, charred brown #2A1D17, ember terracotta #A8432A as the primary, saffron #E8B04B for chips and highlights.
- **Catppuccin**: the Catppuccin palette (catppuccin.com/palette), Latte for light and Mocha for dark, with mauve (#8839EF, #CBA6F7) as the primary. Pages sit on Mantle and cards on Base, so the card is the lighter surface in both.
- **Frappé**: Latte for light and Catppuccin Frappé, the softer and bluer dark, with blue (#1E66F5, #8CAAEE) as the primary.
- **Gruvbox**: the Gruvbox palette (as in the Typora Gruvbox theme): bg0 #FBF1C7 on light and bg0_h #1D2021 on dark, with green (#79740E, #B8BB26) as the primary.

The three community palettes follow their source's colours; only these were adjusted for contrast: the reds (the destructive button's text sits on a wash of its own colour, so Latte's is a darker #AC0C2F, Frappé dark's a lighter #F0B3B4 and Gruvbox dark's a coral #FD8E81), Gruvbox light's primary text (near-white #FFFBEA) and Frappé light's primary text (#F9FBFF). Their token values live in the CSS files, not in the table below.

| Token | Use it for | Citron light | Citron dark | Ember light | Ember dark |
| --- | --- | --- | --- | --- | --- |
| `background` | the page | mauve-white #F6F3F3 | near-black plum #1C141F | flatbread | smoke #17110E |
| `card` | raised surfaces: cards, the title card, sheets | #FFFDFD | #2A1F30 | #FFFBF4 | #241A15 |
| `foreground` | text | plum | mauve-white | charred brown | #F3E9DA |
| `muted-foreground` | secondary text: metadata, ingredient names, notes | slate #5A5560 | #BFB2BB | #6B5547 | #C4B3A2 |
| `primary` | the one main action per view; the focus ring too, except Citron light, where the ring is plum (yellow is near 1:1 on the pale page) | yellow | yellow | terracotta | #E8875C |
| `primary-hover` | primary on hover (solid, never translucent) | #EBDD0F | #FFF45C | #923822 | #F09A73 |
| `secondary` | chips and a second, softer action | pale mauve | slate | saffron | clay #4A3328 |
| `accent` | selected and hovered rows, menu items in focus | pale clay | plum | #F3E4CF | #3A2A22 |
| `muted` | tinted panels: chips, the ingredient panel | #ECE7E8 | #33273A | #EFE5D3 | #2E221C |
| `destructive` | delete and irreversible actions only: a true red, never the primary | | | | |
| `dock`, `dock-foreground`, `dock-border` | the floating dock: its surface, icons and edge | plum, mauve-white | plum, #9D8D8F hairline | brown, cream | clay, #7A6454 hairline |
| `dock-hover`, `dock-hover-foreground` | a dock tile under the pointer or keyboard focus | pale mauve, plum | mauve, near-black | saffron, brown | saffron, near-black |
| `dock-ring` | focus rings on the dock, where the page ring would vanish | yellow | yellow | saffron | ember |

Rules:
- Use one `primary` button per view. Use `secondary` or outline for the rest.
- Never put text on a translucent fill: the contrast tests can't see it.
- A new family means two files (light and dark), their `@import`s in `globals.css` and one entry in `FAMILIES` (`services/palettes`); the tests cover it automatically, including its picker swatches.

### Type

| Role | Font | Size / line height | Weight |
| --- | --- | --- | --- |
| Display (recipe title) | Newsreader | 40/44 on phone, 56/60 from `md`, -0.01em tracking | 500 |
| H1 page title | Newsreader | 32/38 | 500 |
| H2 section (Ingredients, Method) | Newsreader | 26/32 | 600 |
| Card title (library cards) | Newsreader | 19/24 | 600 |
| H3 group (The tarka) | Atkinson Hyperlegible Next | 15/22 | 600 |
| Body | Atkinson Hyperlegible Next | 16/26 | 400 |
| Step text | Atkinson Hyperlegible Next | 18/30 | 400 |
| Cooking step (`text-cook`, `text-cook-lg` from `md`) | Atkinson Hyperlegible Next | 28/40 on phone, 36/52 from `md` | 400 |
| Small (`text-small`): hints, metadata, status lines | Atkinson Hyperlegible Next | 13/18 | 400 |
| Label caps (PREP, COOK) | Atkinson Hyperlegible Next | 12/16, +0.08em tracking, uppercase | 500 |

- Newsreader is for headings only. Atkinson Hyperlegible Next is for everything people read in bulk or interact with: its letters (1, l, I; 0, O) stay distinct at arm's length, which matters at the stove. Large Newsreader sizes use weight 500; 600 looks heavy above 32 px.
- Ingredient lines use **bold `foreground`** for amount and unit, `muted-foreground` for the name, and *italic muted* for the note.
- Use tabular numbers (`tabular-nums`) for amounts, timings and anything that animates.
- Both fonts are bundled and cover Latin only. Persian and Arabic text falls back to the system font.

### Space, shape, depth

- **Space:** the Tailwind 4 px scale. Page gutter is 16 px on phones and 32 px from `md`. Vertical rhythm between sections is 48 px.
- **Radius:** `--radius` is 0.75rem. Cards and sheets use `rounded-xl`, buttons and inputs `rounded-lg`, chips `rounded-full`.
- **Depth:** a soft shadow tinted with the text colour for floating things only: the dock, the title card, popovers and dialogs. Cards in a grid get a hairline `border` and a resting `shadow-card` (the palette's text colour at 8–10%, so each palette tints its own), and on hover lift 4 px and take `shadow-float`. Card against page is only about 1.1:1 in Citron light, so the border and shadow together do the separating. Lists use hairline dividers, not cards.

### Motion

Motion comes from the `motion` package (Motion for React), through SmoothUI components or `m.*` elements. The root wraps the app in `LazyMotion` (strict), so use `m.div`, never `motion.div`; components that animate load lazily to keep Motion out of the first bundle.

| Token | Value | Use |
| --- | --- | --- |
| spring-soft | `{ type: "spring", stiffness: 260, damping: 24 }` | card lift, the dock |
| ease-out | `cubic-bezier(.22, 1, .36, 1)`, 200–400 ms | fades, photo zoom |
| stagger | 40–60 ms per item, at most 8 items | lists entering |

- **Do:**
  - cards lift 4 px on hover, and the photo zooms to 1.05
  - buttons and dock tiles scale to 0.97 when pressed (150 ms ease-out), and recipe cards to 0.98, so every press is acknowledged (none with Reduce Motion)
  - disabled buttons use `muted` and `muted-foreground`, never a faded opacity: faded text fails contrast and looks broken
  - dock tiles lift 4 px on hover (not on keyboard focus)
  - lists stagger in
  - numbers roll when they change (servings)
  - skeletons stand in for loading content
- **Don't:**
  - loop anything
  - animate layout while someone reads a step
  - use parallax
  - animate more than one element on a single click
- **Reduce Motion:** a global `prefers-reduced-motion` rule in `globals.css` cuts every CSS animation and transition (menus, popovers, sheets from tw-animate-css) to near zero. Every Motion animation goes through Motion's `useReducedMotion` or `MotionConfig reducedMotion="user"`. State changes still happen, just instantly. The skeleton's fade is CSS with `motion-reduce:animate-none`, so it shows before Motion's lazy features load. List entrances (Animated List) are CSS too, so content never waits on Motion's lazy chunk.

## Layout

- **Header:** logo on the start side, on the page gutter (16 px, 32 px from `md`). On the end side, the user menu: the avatar (the cook's initials) opens a dropdown with Profile, Households, Admin (admins only), a labelled **Tools** group (Converter, Planner) and Sign out. No navigation lives in the header itself.
- **Section tabs:** screens that share a parent sit under one H1 with a row of link tabs (`components/section-tabs`): **Library** holds Recipes, Collections, Labels and Offline (and the dock's Library tile stays marked on all four); **Preferences** holds Appearance, Food and Your data; **Shopping** holds Lists and Pantry; **Admin** holds General, People (registration, invite links, usage), Backup and Moderation. Each tab keeps its own address. A signed-out visitor's offline page has no tabs.
- **Dock:** a floating bar on the `dock` tokens, centred at the bottom on every screen size: Library, Explore, **+ New** (the primary, in the middle), Shopping, Planner. All five fit a 320 px screen. It is dark in light palettes; in dark palettes a dark bar would vanish, so it is a lighter surface with a hairline edge. On hover a tile lifts 4 px (spring-soft) onto a `dock-hover` pill with a soft glow, and its name slides in above it (ease-out, 150 ms). Keyboard focus shows the pill and name at once, without the lift or slide: keyboard moves want instant state. Tiles never change size and neighbours never move. Pressing scales the tile to 0.97. With Reduce Motion there is no lift or slide; the pill still shows. Touch screens get no hover state, so nothing stays lit after a tap. The current page gets a filled tile and a dot. It respects the safe-area inset. Content gets bottom padding so the dock never hides the last item. Setup and the account pages (sign in, sign up, password reset, email confirmation) have no dock.
- **Page:** signed-in pages use the `Page` shell (`components/page.tsx`): the gutter, 32 px above the H1, and 24 px between the H1 and each block below it. Its widths are reading (`max-w-2xl`, forms and lists), recipe (`max-w-5xl`, the recipe page, its preview and snapshots) and grid (1200 px).
- **Offline:** a `muted` banner above the header (`role="status"`, icon and text, never colour alone) says edits need a connection and links to Saved on this device. Controls that need the network stay visible but disabled, with the reason as visible text beside them; screens that only write (new, edit, history, settings, admin) are replaced by a "needs a connection" state. Keep offline is a checkbox item in the recipe's More menu; choosing it confirms with a toast.
- **Width:** reading content is at most 72ch. Grids are at most 1200 px.
- **Breakpoints:** Tailwind defaults (`sm` 640, `md` 768, `lg` 1024). Design at 375 px, check at 768 and 1280.
- **Right to left:** use logical utilities (`ms-`, `pe-`, `start-`), never `ml-` or `left-`. Directional icons flip.

## Components

Start with what's already in `components/ui` (shadcn on Radix). Add SmoothUI components only from this list. They install through the shadcn registry (`@smoothui/<name>`), use our tokens, and become owned code.

| Need | Component |
| --- | --- |
| Navigation | SmoothUI **Dock** |
| Servings and timings that change | SmoothUI **Number Flow** |
| Ingredients and steps entering | SmoothUI **Animated List** |
| Loading | SmoothUI **Content Skeleton** |
| Editor text fields | SmoothUI **Float Input**, or shadcn Input |
| Cover upload (E03) | SmoothUI **Animated File Upload** |
| Copy a link (share sheet, invite links) | `CopyLinkField`: SmoothUI **Button Copy**'s pattern on a shadcn Button. The label turns to Copied with a tick for 2 s, the button's name stays Copy link, and a status line announces it. If the clipboard refuses, it says so and selects the link |
| Palette (light and dark sections) | shadcn Radio Group cards under Preferences, Appearance: a search field, then swatch cards |
| One of a few, each needing a line of explanation (registration, measurements) | `ChoiceCards`: shadcn Radio Group, each card wholly clickable |
| Several of a list (diets, allergens) | `MultiSelect`: a searchable shadcn Popover of checkboxes, with the choices as removable chips |
| A group of related settings | `SettingsCard` |
| Hover details, user menu | SmoothUI **Rich Popover**, or shadcn Dropdown Menu |
| Everything else | shadcn/ui |

**Not allowed:** shaders, orbs, text effects (scramble, typewriter, wave), cursor effects, 3D tilt, and anything built on GSAP. Something else needs a line in this table first.

## Icons

- **Set:** [Tabler Icons](https://tabler.io/icons) (`@tabler/icons-react`), outline only. No other icon set; the brand mark is the one exception. `components.json` names Tabler, so shadcn adds new components with Tabler icons.
- **Stroke:** 1.75, set once in `globals.css` on `.tabler-icon`. Don't pass `stroke` at call sites.
- **Size:** 16 px (`size-4`) in buttons, menus and fields, which the shadcn primitives already apply to their `svg`; 20 px in the dock. Don't pass `size`.
- **Where:** on actions only, before the label: the recipe actions (Edit, Share, History, Delete, Remix), Save and Cancel, add, move and remove in the editor, Copy, Try again, the user menu, the dock, and the admin's invite actions. Not on headings, body text, chips or the auth pages' submit buttons. One icon per action, the same icon for the same action everywhere (Delete and Remove are a bin, Add is a plus).
- **Names:** an icon beside a visible label gets `aria-hidden`. An icon-only button keeps its own name in `aria-label` (Move up, Move down, Remove). Tabler adds no `<title>` and no `aria-hidden` of its own, so pass `aria-hidden` every time.
- **Right to left:** an icon that means forward or back flips. A symmetric chevron gets `rtl:rotate-180`; an asymmetric icon (arrows through a door, like sign in and sign out) gets `rtl:-scale-x-100`, a mirror, since rotating would turn it upside down. Up and down, plus, bin and the like don't flip.

## Patterns

### Recipe page

1. A full-width cover photo, about 40% of the viewport height on phones.
2. A **title card** on `card` overlapping the photo's bottom edge by 48 px. It holds diet chips, the title (Display), a description, then the info row: serves, prep, cook and total. Each has a value and a label-caps caption, separated by hairline dividers.
3. The title card closes with one row of actions under a hairline: **Cook** (primary, for anyone who can read the recipe) and **Edit** (the owner; other cooks get Remix, visitors Sign in to remix) at the start; the favourite heart, Share and ⋯ More as 44 px outline icon buttons at the end. On phones Edit is its pencil alone, so the row stays on one line. More holds Keep offline (a checked item when on), Organise, History and Delete (owner), Report (others). The kitchen converter opens from a button beside the Ingredients heading.
4. From `md`: **Ingredients** (1 part) and **Method** (1.6 parts) side by side, with ingredients sticky. On phones they stack, ingredients first.
5. Steps have `muted-foreground` numbers (solid, never faded: a cook glancing back at the counter finds their place by them) and a group heading per section.
6. With no cover photo, the title card sits at the top with a `muted` band behind it, not an empty photo frame.

### Welcome

- `/welcome`, for every new account: two short steps, no tour, no dock. **How you cook** is the Food tab's own form (changes save themselves), then **Next** or **Skip welcome**. **Your first recipe** offers **Import from a link** (primary) and **Write it yourself** (outline), a line naming **Paste a list**, one line about cooking mode, and **Not now**.
- Only `/` and the library send someone there, until they finish or skip; deep links, being offline and a failed check never do. Focus moves to the second step's title.

### Editor

- A tabbed form: **Basics**, **Ingredients**, **Method**, **Details**. Save and Cancel are always visible.
- **Preview** is the last tab on every screen size (the tab list scrolls sideways on phones). It renders the real recipe page from unsaved input, read-only.
- **Basics:** two headed parts, the recipe, then serves and time. Difficulty is a row of pills (`components/pill-choice`); **Makes** has − and + beside it.
- **Ingredients and Method:** one numbered row per line in a bordered card, with Move and Remove (and a line's extras) in its ⋯ menu. A group name field appears once there is a second group or a name.
- **Details:** diets and allergens use the same dropdown with removable chips as the Food preferences.
- **Photos:** the gallery is a two-column grid from `sm`, moved with arrow buttons.
- A stale save (409) keeps the current Reload flow.
- Leaving with unsaved changes, by Cancel, the dock, the logo or closing the tab, asks "Discard your changes?" first (the router's blocker). Saving leaves without asking.

### Library

- A grid of recipe cards: photo, title (Card title, Newsreader 19/24), and one metadata line (total time, then the main diet). Cards without a photo show a watercolour chef's-hat placeholder (`components/photo/RecipePlaceholder`), picked from the recipe's name so its card and page match. Two paintings give many looks: the name also decides a mirror, a 1.25× zoom into one of five corners or the centre, and a hue shift of up to ±18°, so a library of cover-less recipes doesn't repeat one picture. The recipe page's hero uses the same look. Dimmed on dark palettes.
- Columns: 1 below `sm`, 2 from `sm`, 3 from `lg`, 4 from `xl`.
- Each card is one link, named by the title. A shared recipe (Unlisted or Public) shows its visibility as a chip on the tile; Private, the default, shows none.
- The page has no New button of its own: the dock's **+ New** is the primary. The first-use empty state offers **Import from a link** first, the fastest way to a first recipe, with **New recipe** beside it (outline).

### Import

- `/recipes/import`, reached from **Import from a link** on the new-recipe page and the empty library. One labelled link field, **Import**, a polite status line, then recent imports as a hairline list. The draft opens as soon as it is ready. A failed one offers **Try again** and **Write it yourself**, which keeps the link with the recipe.
- When the operator has set an AI key (`aiImport` on the public instance info), the import page also shows a bordered **Import with AI** section above the recent list: a short accuracy and privacy notice, Text / Link / Photo tabs, and **Make a draft**, which opens the Private draft (flagged unchecked) straight away. Hidden otherwise.
- **Import an export** is a card under Export on Your data: a file drop zone, an **Update recipes that changed** checkbox with its consequence as visible text, and **Import**. The result stays in the card: a status line, then a headed list for each outcome; a long list nobody needs to read (already up to date) folds into a native `<details>` disclosure with its count in the summary.
- On an unchecked import the owner sees a bordered notice above the recipe naming what to check, with **Edit and check**, **Mark as checked** and **Discard** (deletes the draft after a confirm, then returns to the import page). A line kept as written says so in words under it. The source shows in the byline as a link named by its site.

### Filter bar

Library and Explore share one bar (`components/recipe-filters`), above the grid.

- One row: the search box (applied after a 300 ms pause or on Enter), Explore's sort, then **Filters**. Search and sort have screen-reader labels only; below 640 px sort and Filters are 44 px icon buttons, with the number of filters beside the Filters icon.
- **Filters** is a button that opens a **Sheet** from the inline-end edge. The button shows how many filters are on: "Filters (2)".
- The Sheet edits a draft and applies it with **Show recipes**, so typing a cuisine doesn't reload the list per letter. It holds time (up to 15 to 120 min), difficulty, cuisine, ingredients (add and remove as chips; every one must appear), diet and free-from multi-selects (a searchable dropdown of checkboxes, chosen ones as removable chips). Library adds category, tag and a Favourites only switch; Explore doesn't, since those are the viewer's private labels.
- Active filters sit under the bar as removable chips (the remove button is a 44 px target named "Remove filter: Vegan"), then **Clear all**, which also empties the search box.
- A polite status line says "Recipes shown: 12" (or "so far, more to load") so screen-reader users hear the result change.
- Filters are URL state, so a view is linkable and Back works. An empty result says "No recipes match these filters." with **Clear all**; an empty library shows its first-use state instead (States, below).
- The grid pages 24 at a time with a **Load more** button. It stays in place while loading (`aria-disabled`, so focus stays on it), and when the page arrives focus moves to the first new card.

### Favourite button

A heart on the photo's top-end corner of a card, shown only when signed in. It is a 44 px round `card` button beside the card's link (a button can't sit inside a link), a toggle with `aria-pressed`, named by what it does next: "Add to favourites" or "Remove from favourites". The filled heart is the state; colour never carries it alone.

### Households

`/households` (from the account menu) lists your households, with a field to start one and one to join with a code. A household may have a picture (round, initials without one), shown on the list and above its name; owners and admins change it under **Settings**, members only see it. A household's page stacks cards: **Shared here** (links, with Stop sharing on your own), **People** (a role Select where you may change it, Remove, and Leave on yourself), and for owners and admins **Invite someone** (role, an email field only when the server can send mail, then the code and `CopyLinkField`, shown once) and **Settings**. Leave, Remove, Revoke and Delete household ask first in an AlertDialog. The join page does nothing until **Join** is pressed. Sharing is a Switch per household that saves at once: in a recipe's Share sheet, and behind **Share with household** on your own collection or shopping list. A shared collection's household also gets a Select, **Can view** or **Can add recipes**. Someone else's collection says in a muted line whether you may add to it; adding happens in the recipe's Organise sheet, under **Shared with you**. The household's shared list pages with **Load more**.

### Organise sheet

A signed-in viewer's recipe page has a **favourite toggle** (outline icon button, `aria-pressed`, filled heart when on) and **Organise** in the More menu, which opens a **Sheet** from the inline-end edge. There is no Save button: every change applies at once. The owner sees their private filing first (a Category select with None, tag checkboxes) and a "New category" or "New tag" field each; everyone signed in sees **Collections**, a checkbox per collection, and a "New collection" field that creates it and adds the recipe. The owner's category and tags also show as plain text under the byline; nobody else sees them. A signed-out visitor sees none of this. A name already in use (409) is a field error under that field. `/collections` and `/settings/organisation` list names with counts, rename in place and delete behind an AlertDialog that says the recipes stay.

### Explore card

The library card plus one line under the metadata: "By {author}". Explore opens at `/`, with a sort select (Newest, Recently updated, Most favourited, Most remixed) in the filter bar's row. A visitor turned away (401) is asked to sign in; a rate-limited one (429) is told to wait.

### Shopping lists

- `/shopping` (H1 **Shopping**, tab **Lists**) lists your shopping lists under a **List name** field; each row is one link with what is left to buy. Adding a list opens it.
- A list has one **Add an item** field ("2 kg potatoes"), which keeps focus so several can be typed in a row.
- Each item row is at least 56 px and ticks from anywhere but its pencil, for a thumb in a shop. A ticked item is struck through *and* checked, and stays where it is.
- The pencil opens a **Sheet** with the item, amount (with − and +), unit and **Remove from list**. Removing one item needs no confirm; deleting a list does.
- Items are grouped under the part of the shop they are likely in (**Fruit and vegetables**, **Dairy and eggs** and so on), guessed from the name and never stored. A list that falls in one group has no headings. A ticked item does not move.
- Offline, an open list stays readable and its controls are disabled with the reason.
- A list shared with you says **Shared by** and the owner's name, here and on the lists page, and has no rename, delete or share. A household viewer gets no add field or pencils, and the checkboxes are disabled.

### Pantry

What you already have at home: each thing with, if you like, an amount, an expiry date, a place, notes and one photo. It lives under Shopping, never in the dock.

- `/shopping/pantry` (tab **Pantry**): one line on what it does, **Add to the pantry**, a status line, the shelves, **Share with household** (owner), then **Shared with you** as list rows named by owner.
- A shared pantry opens at `/shopping/{id}` with **Pantry** as the back link. A household viewer gets no add field and no bins.
- **Shelves:** H2 per place (Fridge, Freezer, Cupboard, the cook's own A to Z, then **No place set**), no heading while nothing has a place. In a shelf, earliest date first, undated last.
- **Row** (at least 56 px): the whole row opens the item (a button over the row, as a planned meal's card does); a small photo if there is one, the amount in bold, the name, then the date. The bin sits above that button: no confirm; focus moves to the next bin, else the previous, else the field.
- **Dates** are judged by the viewer's own day. **Expired** (before today) and **Expires soon** (today and the next 3 days) are `secondary` chips with a word, an icon and the date; a later date is plain muted text. Never colour alone.
- **Item sheet** (inline end): name, amount with − and +, unit, **Expiry date**, **Where it's kept** pills (Not set, the three presets, Somewhere else with its own field), notes, photo, **Save** (only what changed is sent). A viewer, or anyone offline, gets the same sheet to read. Closing returns focus to the row.
- Adding something already there says so in the status line, or that the amount was updated.
- On a shopping list, an unticked item you already have carries an **Already have** chip (`secondary`, words, no icon) under its name, inside the checkbox's label. If everything that matches is past its date it reads **Already have · expired**. Nothing is ticked, hidden or struck through.

### Meal planner

- `/planner`, from the dock or Tools: **Week** (the default) and **Month**, both in the address, with Previous, **Today** and Next. Weeks start on Monday. **Add meal** is the primary; **Meal times** is beside it.
- **Week:** seven days in one bordered box, divided by hairlines: a list on phones, seven columns from `lg`. Today is tinted `muted` and says Today. A meal is a card: slot and time, name, a `secondary` chip with the household it belongs to, and a note. The whole card opens it for editing, and the sheet links to the recipe. A household viewer's card opens nothing; there, and offline, the name links to the recipe. Each day has its own **+**.
- **Month:** a seven-column grid; each day is one link to its week. Phones show how many meals, from `md` the names.
- **One Sheet** adds and edits: **Plan for** (My meals or a household, the last one used already chosen), **Recipe or meal** (one field: your matching recipes are offered, any other text is kept as written), date, meal pills, time, servings, notes. **Remove from plan** needs no confirm.
- **Shopping list** (outline, beside Meal times) opens a Sheet: **From**, **To** (what is left of the week or month shown), **Meals from** for a household member, and a name. The same Sheet then says how many things the new list holds and names what was left off (**Already have**, **Optional**, meals with no ingredients) above **Open list**. Nothing is left off without being named. Under **Already have**, a line reads **… · expired** when everything that matches it in the pantry is past its date.
- A recipe's More menu has **Add to meal plan**, the way to plan a shared or public recipe.
- Offline, what is loaded stays readable and the controls are disabled with the reason.

### Kitchen converter

The same form (`components/converter`) on `/convert`, which anyone can open (signed-in cooks find it under Tools in the account menu), and in a Sheet from a recipe's Ingredients heading and cooking mode's tools. There it offers **From this recipe**, which fills the amount and unit from an ingredient line, never its density.

- What to convert, amount, from and to; the result updates as you type, on a `muted` panel, and is read politely.
- A conversion within one kind (grams to ounces, cups to millilitres, °C to °F, inches to centimetres) says it is exact for any ingredient, with no warning.
- Weight to volume or back asks for the ingredient. It shows a warning alert with an icon and words before the fields, prefixes the figure with ≈ (spoken "about") and says it is approximate. It is the only place a density is used.

### Setup

Three steps in one `AuthCard`, named in an ordered list; focus moves to the step's heading. The last, **Get your Tanoor ready**, is optional: short sections divided by a hairline (never cards inside the card), only those that apply to this instance, and one primary button to the library, which is also how you skip it.

### States

- **Loading:** a Content Skeleton with the same shape as the content. No spinners for content. The skeleton fades in once and never pulses; it is hidden from screen readers, which hear a busy container and a "Loading…" status instead.
- **Empty:** `EmptyState`. A new person's first look is onboarding, so it has a `title`, a sentence saying what will appear here and why it's worth it, and the next action:
  - **Library:** the watercolour chef's hat (from `sm` up), "Your recipes will live here", **Import from a link**, then **New recipe** (outline).
  - **Explore:** **Go to your library**; a signed-out visitor gets **Sign in**.
  - **A collection:** **Go to your recipes**.
  - **Collections:** text only, since the add field sits just above. An action already in view is never repeated (Create invite link too).

  A search or filter that matched nothing is not first use: one sentence and its way out (**Clear all**), no title. A list whose page already explains it (categories, tags) stays one sentence.
- **Error:** what happened and what to do, with a Retry where it helps. Never show raw server text.
- **Toasts:** for confirmations that need no action, such as "Saved Red lentil dal." Errors that need action go inline. Sonner shows them at the bottom centre, above the dock.
- **Saving:** a form's Save button is off until something changed, and one line beside it says why or what is going on: "No changes to save", the field problem in words, "Unsaved changes" (a dot and text, never colour alone) or "Saved". `SaveBar` does this for Admin, where each tab saves its own settings. Preferences has no Save button: a change saves itself, a status line says Saving… then Saved, and a failure offers Try again. The recipe editor shows the same tag beside Save and keeps Save on, since validation runs on submit.
- **Confirm:** an AlertDialog only for deleting or irreversible actions, naming the thing: "Delete 'Red lentil dal'?"

## Voice

- British English, plain and warm. Short sentences, with verbs on buttons ("Save recipe", not "Submit").
- Speak to the cook ("your recipes"). Never blame them ("That code didn't match", not "Invalid input").
- All strings go through i18next. Never hard-code copy in components.
  - The exception is `/styleguide`'s sample and demo copy (recipe names, field labels, example errors), which is literal. Its own chrome (headings, intro, state names) still goes through i18next.

## Journeys

What "polished" means for the main paths. Each needs to feel finished at 375 px and 1280 px, in both palettes.

1. **Sign in:** a centred card on `card` over `background`, the logo at its top, the error inline under its field.
2. **Empty library:** a welcoming first-use state: import from a link first, or write a recipe (the dock's **+ New** does the latter too).
3. **First recipe:** the editor opens on Basics. A title alone is enough to save. Preview is one tap away.
4. **View:** the recipe page pattern above. Cook is the main action.
5. **Edit, then History:** edits save with a toast, and history lists versions with who changed what and when. An older version's page has a Restore button (no confirm: the restore is a new version, undone by restoring the one before).
6. **Share:** a sheet with the visibility options. A cover photo is not needed to share. A recipe hidden by an admin says so and offers no link to copy. Copying the link uses `CopyLinkField`: the button reads Copied for a moment and the status line announces it.

## Full-screen recipe

`/recipes/:id/full`, from **Full screen** in the recipe's More menu (signed-in cooks): the whole recipe for a tablet or laptop on the counter, with no header or dock. It asks the browser to fill the screen where the browser can.

- From `md`, a slim bar over two panes that scroll on their own: the cover photo, square, above the ingredients (scale and ticks, shared with cooking mode), and the method. From `2xl` the method takes two columns, read across. Phones stack them in one page.
- A step's number marks it as where you are; **Step by step** opens cooking mode there. Timers are cooking mode's.

## Cooking mode

A full-screen route (`/recipes/:id/cook?step=N`), not an overlay: the header and dock are gone.

- **One step at a time** in `text-cook` type, with the section name above it and the photo below. Step changes move focus to the step heading; they replace the history entry, so Back leaves cooking.
- **Bottom bar** (fixed, safe-area aware): Previous, "Step 3 of 8", Next (Finish on the last step). 56 px tall, so a floury thumb hits it.
- **Tools** under the header: Ingredients (a bottom sheet; a permanent column from `lg`), Add a timer, Notes. Timers sit under the tools, always in view; a finished one is bordered 2 px and says "Done" in words.
- **Ingredients** carry a scale stepper (servings if the recipe states a yield, else a multiplier in halves) and a checkbox per line. Ticked lines are struck through *and* checked, never colour alone. Scaling is display only and rounds to measurable fractions.
- **Alerts:** a timer ending is announced assertively, vibrates and beeps; the countdown itself is silent. No animation is added in cooking mode.
- **Keep awake** uses the Wake Lock API; where it is missing the header says the screen may switch off.
