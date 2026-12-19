// The cookbook as a pdfmake document: pure (recipes in, bytes out), so it is testable without a database.
// Newsreader (SIL OFL, the web app's heading face) covers Latin, Latin Extended-A and Vietnamese. Any other
// script is not in the font: it prints as "?" rather than as empty boxes (see `printable`).
import { join } from 'node:path';
import { amountText, durationMinutes, type RecipeDocument, totalTime } from '@tanoor/core/recipes';
import pdfmake from 'pdfmake';

/** A pdfmake content node: text, or an object whose keys pdfmake documents. */
type Content = string | { [key: string]: unknown };

export interface CookbookRecipe {
  document: RecipeDocument;
  author: string;
  /** The page the recipe was imported from, when the owner kept it. */
  isBasedOnUrl: string | null;
  /** The reader's own cooking note, when they wrote one. */
  cookingNote: string | null;
  /** The cover photo as JPEG bytes, or null when there is none or it could not be read. */
  photo: Uint8Array | null;
}

export interface CookbookOptions {
  title: string;
  /** Shown on the cover. */
  compiledBy: string;
  date: Date;
  pageSize: 'A4' | 'LETTER';
  notes: boolean;
}

const FONT_DIR = join(import.meta.dir, 'fonts');
// Nothing in a recipe may make the renderer fetch a URL or read a file: only our bundled fonts load from disk.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path: string) => path.startsWith(FONT_DIR));
const font = (name: string): string => join(FONT_DIR, `Newsreader-${name}.ttf`);
pdfmake.setFonts({
  Newsreader: {
    normal: font('Regular'),
    bold: font('SemiBold'),
    italics: font('Italic'),
    bolditalics: font('SemiBoldItalic'),
  },
});

// The code point ranges Newsreader has a glyph for (read from its cmap).
const COVERED: readonly (readonly [number, number])[] = [
  [0x20, 0x7e],
  [0xa0, 0x131],
  [0x134, 0x148],
  [0x14a, 0x17e],
  [0x18f, 0x18f],
  [0x192, 0x192],
  [0x1a0, 0x1a1],
  [0x1af, 0x1b0],
  [0x1fa, 0x21b],
  [0x259, 0x259],
  [0x2bc, 0x2bc],
  [0x2c6, 0x2c6],
  [0x2da, 0x2da],
  [0x2dc, 0x2dc],
  [0x1e80, 0x1e85],
  [0x1e9e, 0x1e9e],
  [0x1ea0, 0x1ef9],
  [0x2010, 0x2010],
  [0x2013, 0x2014],
  [0x2018, 0x201a],
  [0x201c, 0x201e],
  [0x2020, 0x2022],
  [0x2026, 0x2026],
  [0x2030, 0x2030],
  [0x2032, 0x2033],
  [0x2039, 0x203a],
  [0x2044, 0x2044],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
  [0x2212, 0x2212],
  [0x2215, 0x2215],
];
const covered = (cp: number): boolean => COVERED.some(([a, b]) => cp >= a && cp <= b);

/** Text the font can print: NFC, tabs as spaces, anything it has no glyph for as "?" (newlines stay). */
export function printable(text: string): string {
  return [...text.normalize('NFC')]
    .map((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      if (ch === '\n') return ch;
      if (ch === '\t') return ' ';
      return covered(cp) ? ch : '?';
    })
    .join('');
}

const INK = '#2b2622';
const MUTED = '#6b625a';
const ACCENT = '#9a4a22';
const RULE = '#d9cfc4';

const minutes = (iso: string | null): string | null => {
  const m = iso ? durationMinutes(iso) : null;
  if (!m) return null;
  return [m >= 60 ? `${Math.floor(m / 60)} h` : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ');
};

const label = (id: string): string => id.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');

function facts(d: RecipeDocument): string[] {
  const y = d.recipeYield;
  const total = totalTime(d);
  return [
    y && `Yield ${y.value} ${y.unitText}`,
    minutes(d.prepTime) && `Prep ${minutes(d.prepTime)}`,
    minutes(d.cookTime) && `Cook ${minutes(d.cookTime)}`,
    minutes(total) && `Total ${minutes(total)}`,
    d.difficulty && `Difficulty ${d.difficulty}`,
    d.recipeCuisine,
  ].filter((x): x is string => Boolean(x));
}

const heading = (text: string): Content => ({
  text: text.toUpperCase(),
  style: 'label',
  margin: [0, 16, 0, 6],
});

function recipePage(r: CookbookRecipe, images: Record<string, string>, i: number, o: CookbookOptions): Content[] {
  const d = r.document;
  const out: Content[] = [];
  out.push({
    text: printable(d.name),
    style: 'recipeTitle',
    tocItem: true,
    pageBreak: 'before',
  });
  const credit = [r.author && `By ${printable(r.author)}`, d.citation && printable(d.citation)]
    .filter(Boolean)
    .join(' · ');
  if (credit) out.push({ text: credit, style: 'muted', margin: [0, 2, 0, 0] });
  if (r.isBasedOnUrl && /^https?:\/\//i.test(r.isBasedOnUrl)) {
    out.push({ text: `Source: ${printable(r.isBasedOnUrl)}`, link: r.isBasedOnUrl, style: 'muted', color: ACCENT });
  }
  if (d.description) out.push({ text: printable(d.description), italics: true, margin: [0, 10, 0, 0] });
  const meta = facts(d);
  const tags = [
    ...d.suitableForDiet.map((x) => label(x.replace(/Diet$/, ''))),
    ...(d.allergens.length ? [`Contains ${d.allergens.map(label).join(', ')}`] : []),
  ];
  out.push({
    canvas: [{ type: 'line', x1: 0, y1: 0, x2: 480, y2: 0, lineWidth: 0.7, lineColor: RULE }],
    margin: [0, 12, 0, 8],
  });
  if (meta.length) out.push({ text: meta.join('   ·   '), style: 'facts' });
  if (tags.length) out.push({ text: printable(tags.join(' · ')), style: 'muted', margin: [0, 3, 0, 0] });
  const key = `photo${i}`;
  if (images[key]) out.push({ image: key, fit: [480, 250], alignment: 'center', margin: [0, 14, 0, 0] });

  out.push(heading('Ingredients'));
  for (const s of d.recipeIngredient) {
    if (s.name) out.push({ text: printable(s.name), bold: true, margin: [0, 6, 0, 3] });
    out.push({
      ul: s.items.map((it) => {
        const alts = it.alternatives.map((a) => ` or ${amountText(a)}`).join('');
        return printable(
          `${amountText(it)}${it.preparation ? `, ${it.preparation}` : ''}${alts}${it.optional ? ' (optional)' : ''}`,
        );
      }),
      markerColor: ACCENT,
      margin: [0, 0, 0, 2],
    });
  }
  out.push(heading('Method'));
  let n = 1;
  for (const s of d.recipeInstructions) {
    if (s.name) out.push({ text: printable(s.name), bold: true, margin: [0, 6, 0, 3] });
    out.push({
      ol: s.itemListElement.map((x) => printable(x.text)),
      start: n,
      markerColor: ACCENT,
      margin: [0, 0, 0, 4],
    });
    n += s.itemListElement.length;
  }
  const notes = [
    o.notes && d.notes ? { head: 'Notes', text: d.notes } : null,
    o.notes && r.cookingNote ? { head: 'Your cooking note', text: r.cookingNote } : null,
  ];
  for (const note of notes) {
    if (!note) continue;
    out.push(heading(note.head), { text: printable(note.text), color: INK });
  }
  return out;
}

/** The document definition plus the photos it names, keyed `photo<i>` (data URLs, as pdfmake takes them). */
export function cookbookDefinition(recipes: readonly CookbookRecipe[], o: CookbookOptions): object {
  const images: Record<string, string> = {};
  recipes.forEach((r, i) => {
    if (r.photo) images[`photo${i}`] = `data:image/jpeg;base64,${Buffer.from(r.photo).toString('base64')}`;
  });
  const coverIndex = recipes.findIndex((r) => r.photo);
  const date = o.date.toISOString().slice(0, 10);
  const content: Content[] = [
    { text: printable(o.title), style: 'coverTitle', margin: [0, 150, 0, 8] },
    { text: `${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`, style: 'coverSub' },
    {
      text: [o.compiledBy && `Compiled by ${printable(o.compiledBy)}`, date].filter(Boolean).join(' · '),
      style: 'muted',
      margin: [0, 6, 0, 30],
    },
    ...(coverIndex >= 0 ? [{ image: `photo${coverIndex}`, fit: [420, 300] as [number, number] } as Content] : []),
    { text: 'Contents', style: 'recipeTitle', pageBreak: 'before', margin: [0, 0, 0, 14] },
    { toc: { textStyle: { fontSize: 12 }, numberStyle: { fontSize: 12, color: MUTED }, textMargin: [0, 3, 0, 3] } },
    ...recipes.flatMap((r, i) => recipePage(r, images, i, o)),
  ];
  return {
    // Keywords stay plain text in the file (page text is glyph ids), so search tools and tests can read the names.
    info: {
      title: printable(o.title),
      creator: 'Tanoor',
      author: printable(o.compiledBy),
      keywords: printable(recipes.map((r) => r.document.name).join(', ')).slice(0, 1000),
    },
    pageSize: o.pageSize,
    pageMargins: [58, 56, 58, 62],
    defaultStyle: { font: 'Newsreader', fontSize: 11.5, lineHeight: 1.25, color: INK },
    styles: {
      coverTitle: { fontSize: 42, bold: true, color: ACCENT, lineHeight: 1.05 },
      coverSub: { fontSize: 18, italics: true, color: INK },
      recipeTitle: { fontSize: 26, bold: true, color: ACCENT, lineHeight: 1.1 },
      label: { fontSize: 9.5, bold: true, color: MUTED, characterSpacing: 1.2 },
      facts: { fontSize: 11.5, bold: true },
      muted: { fontSize: 10.5, color: MUTED },
    },
    images,
    footer: (page: number): Content =>
      page === 1
        ? ''
        : {
            text: `${printable(o.title)}   ·   ${page}`,
            alignment: 'center',
            style: 'muted',
            fontSize: 9,
            margin: [0, 24, 0, 0],
          },
    content,
  };
}

/** The finished PDF. */
export async function renderCookbook(recipes: readonly CookbookRecipe[], o: CookbookOptions): Promise<Uint8Array> {
  return await pdfmake.createPdf(cookbookDefinition(recipes, o)).getBuffer();
}
