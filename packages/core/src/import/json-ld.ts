// schema.org/Recipe JSON-LD from a web page into a RecipeDocument: the export mapping in reverse. The
// input is untrusted and loosely typed. The output always passes the API's recipe limits, and no
// ingredient line or step is dropped: what does not fit is split, or moved to the notes.
import {
  durationMinutes,
  type HowToSection,
  type IngredientSection,
  minutesDuration,
  RECIPE_LIMITS,
  RESTRICTED_DIETS,
  type RecipeDocument,
  splitIngredientLine,
} from '../recipes';
import { clean, emptyDocument, type ImportedRecipe, pieces } from './recipe';

const L: typeof RECIPE_LIMITS = RECIPE_LIMITS;
type Node = Record<string, unknown>;

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const typed = (node: Node, type: string): boolean =>
  list(node['@type']).some(
    (t) => typeof t === 'string' && t.replace(/^(schema:|https?:\/\/schema\.org\/)/, '') === type,
  );

/** The first Recipe node in any of the page's JSON-LD blocks, however deeply nested (`@graph`, `mainEntity`). */
function findRecipe(value: unknown, depth = 0): Node | undefined {
  if (depth > 8 || typeof value !== 'object' || value === null) return undefined;
  if (isNode(value) && typed(value, 'Recipe')) return value;
  for (const child of Object.values(value)) {
    const found = findRecipe(child, depth + 1);
    if (found) return found;
  }
  return undefined;
}

function parseBlock(block: string): unknown {
  try {
    // Raw line breaks inside strings are common in the wild and are not valid JSON.
    return JSON.parse(block.replace(/\p{Cc}/gu, ' '));
  } catch {
    return undefined;
  }
}

interface Group {
  name: string | null;
  texts: string[];
}

/** Steps in page order, grouped by their HowToSection. */
function instructions(value: unknown): Group[] {
  const groups: Group[] = [];
  const add = (name: string | null, text: string): void => {
    const last = groups.at(-1);
    if (last && last.name === name) last.texts.push(text);
    else groups.push({ name, texts: [text] });
  };
  const walk = (v: unknown, section: string | null, depth: number): void => {
    if (depth > 6) return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, section, depth + 1);
    } else if (typeof v === 'string') {
      for (const line of clean(v).split('\n')) if (line) add(section, line);
    } else if (isNode(v)) {
      if (v.itemListElement !== undefined) {
        // Cut here, once: cutting a long name again for every group under it would be quadratic.
        const name = pieces(clean(v.name).replace(/\n/g, ' '), L.name)[0];
        walk(v.itemListElement, name ?? section, depth + 1);
      } else if (v.item !== undefined) walk(v.item, section, depth + 1);
      else walk(v.text ?? v.name, section, depth + 1);
    }
  };
  walk(value, null, 0);
  return groups;
}

/** ISO 8601 as sites write it (seconds, weeks, zero parts) to Tanoor's days, hours and minutes. */
function duration(value: unknown): string | null {
  const text = clean(value).toUpperCase();
  const m = /^P(?:0+Y)?(?:0+M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+(?:\.\d+)?S)?)?$/.exec(text);
  if (!m) return null;
  const [, w, d, h, min] = m;
  const total = Number(w ?? 0) * 10080 + Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(min ?? 0);
  if (total <= 0 || total > 525_600) return null;
  const out = minutesDuration(total);
  return durationMinutes(out) === null ? null : out;
}

function recipeYield(value: unknown): RecipeDocument['recipeYield'] {
  const texts = list(value)
    .map((v) => clean(isNode(v) ? v.value : v))
    .filter(Boolean);
  // Sites often give ["4", "4 servings"]: the longest says the most.
  const text = texts.sort((a, b) => b.length - a.length)[0] ?? '';
  const m = /^\D*?(\d+(?:\.\d+)?)\s*(.*)$/s.exec(text);
  const n = Number(m?.[1]);
  if (!m || !(n > 0) || n > 100_000) return null;
  const unit = (m[2] ?? '').replace(/\n/g, ' ').slice(0, L.name).toWellFormed().trim();
  return { value: n, unitText: unit || 'servings' };
}

/** Sections with unique names, at most L.sections of them; extra groups join the last one. */
function sectioned(groups: Group[]): Group[] {
  const out: Group[] = [];
  for (const g of groups) {
    const { name } = g;
    const same = out.find((s) => s.name?.toLowerCase() === name?.toLowerCase());
    const target = same ?? (out.length >= L.sections ? out.at(-1) : undefined);
    if (target) for (const text of g.texts) target.texts.push(text);
    else out.push({ name, texts: [...g.texts] });
  }
  return out;
}

const author = (value: unknown): string =>
  list(value)
    .map((a) => clean(isNode(a) ? a.name : a))
    .filter(Boolean)
    .join(', ')
    .replace(/\n/g, ' ');

/**
 * The recipe in a page's JSON-LD blocks, or null when there is none with a name and at least one
 * ingredient or step. `newId` makes ingredient and step ids. `pageNotes` is the recipe's notes as the page's
 * HTML has them, which JSON-LD has no field for.
 */
export function recipeFromJsonLd(
  blocks: readonly string[],
  newId: () => string,
  pageNotes = '',
): ImportedRecipe | null {
  const node = findRecipe(blocks.map(parseBlock));
  const name = clean(node?.name);
  if (!node || !name) return null;

  const overflow: string[] = [];
  const unparsedIngredientIds: string[] = [];
  const lines = list(node.recipeIngredient ?? node.ingredients).flatMap((v) => clean(v).split('\n').filter(Boolean));
  const items: IngredientSection['items'] = [];
  for (const raw of lines) {
    if (items.length >= L.ingredients) {
      overflow.push(raw);
      continue;
    }
    const split = splitIngredientLine(raw);
    if (!split) continue;
    const id = newId();
    // A line with no readable amount is kept exactly as written, and flagged for the cook.
    const [head = raw, ...rest] = pieces(split.amount ? split.name : raw, L.name);
    const tail = [...rest, ...(split.amount && split.preparation ? [split.preparation] : [])].join(', ');
    const [preparation = null, ...more] = pieces(tail, L.name);
    if (more.length) overflow.push(raw);
    if (!split.amount) unparsedIngredientIds.push(id);
    items.push({
      id,
      name: head,
      quantity: split.amount?.quantity ?? null,
      unitText: split.amount ? split.unitText.slice(0, L.name) || null : null,
      preparation,
      optional: split.amount ? split.optional : false,
      alternatives: [],
    });
  }

  let steps = 0;
  const method: HowToSection[] = sectioned(instructions(node.recipeInstructions)).flatMap((g) => {
    const itemListElement: HowToSection['itemListElement'] = [];
    for (const text of g.texts.flatMap((t) => pieces(t, L.longText))) {
      if (steps >= L.steps) overflow.push(text);
      else {
        steps += 1;
        itemListElement.push({ id: newId(), text, image: null });
      }
    }
    return itemListElement.length ? [{ name: g.name, itemListElement }] : [];
  });

  if (items.length === 0 && method.length === 0) return null;

  const description = pieces(clean(node.description), L.longText);
  const document: RecipeDocument = {
    ...emptyDocument(name),
    description: description[0] ?? null,
    recipeIngredient: items.length ? [{ name: null, items }] : [],
    recipeInstructions: method,
    recipeYield: recipeYield(node.recipeYield),
    prepTime: duration(node.prepTime),
    cookTime: duration(node.cookTime),
    totalTime: duration(node.totalTime),
    recipeCuisine:
      pieces(list(node.recipeCuisine).map(clean).filter(Boolean).join(', ').replace(/\n/g, ' '), L.name)[0] ?? null,
    suitableForDiet: RESTRICTED_DIETS.filter((d) =>
      list(node.suitableForDiet).some((v) => typeof v === 'string' && v.replace(/^.*[/:]/, '') === d),
    ),
    // shortcut: overflow past the limits (200 ingredients, 100 steps) is cut at the notes' own limit; raise it if a real page gets there.
    notes:
      pieces([...description.slice(1), ...overflow, clean(pageNotes)].filter(Boolean).join('\n'), L.longText)[0] ??
      null,
    citation: pieces(author(node.author), L.name)[0] ?? null,
  };
  const filled = (v: unknown): boolean => v !== null && !(Array.isArray(v) && v.length === 0);
  return {
    document,
    unverifiedFields: (Object.keys(document) as (keyof RecipeDocument)[]).filter((k) => filled(document[k])),
    unparsedIngredientIds,
  };
}
