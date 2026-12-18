// The recipe page for crawlers: the built index.html with the recipe's schema.org JSON-LD in its head, so
// bots that don't run JavaScript still see it. Only for recipes anyone with the link may read (Unlisted and
// Public), decided by the same canRead check as the API with no viewer; anything else gets the plain page.
import { toSchemaOrgRecipe } from '@tanoor/core/recipes';
import type { Db } from '@tanoor/db';
import { getRecipe, present } from './recipes-service';
import { shareTags } from './share-tags';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `html` with the JSON-LD and the link-preview tags added before `</head>`, or `html` unchanged when the recipe isn't open to everyone.
 * The cook page passes `jsonLd: false`: it only needs Unlisted's noindex.
 */
export async function recipePage(
  db: Db,
  html: string,
  id: string,
  appUrl: string,
  { jsonLd = true }: { jsonLd?: boolean } = {},
): Promise<string> {
  if (!UUID.test(id) || !html.includes('</head>')) return html;
  const row = await getRecipe(db, id, null).catch((): null => null);
  if (!row) return html;
  // Unlisted is listed nowhere, so a crawler that runs no JavaScript must be told not to index it either.
  const robots = row.visibility === 'unlisted' ? '<meta name="robots" content="noindex">' : '';
  const withHead = (tags: string): string => html.replace('</head>', () => `${tags}</head>`);
  if (!jsonLd) return robots ? withHead(robots) : html;
  const recipe = await present(db, row, null);
  const original = recipe.isBasedOn?.recipe;
  const json = toSchemaOrgRecipe({
    document: recipe,
    imageUrls: [recipe.image, ...recipe.gallery].flatMap((m: string | null) =>
      m ? [`${appUrl}/api/media/${m}/display`] : [],
    ),
    author: recipe.author.name,
    isBasedOn: original ? `${appUrl}/recipes/${original.id}` : recipe.isBasedOnUrl,
    dateCreated: new Date(recipe.dateCreated),
    dateModified: new Date(recipe.dateModified),
    datePublished: recipe.datePublished ? new Date(recipe.datePublished) : null,
  });
  // `<` is escaped so the recipe's own text can't close the script. The attributes tell the web app not to add a second copy.
  const script = `<script type="application/ld+json" data-recipe-id="${row.id}">${JSON.stringify(json).replace(/</g, '\\u003c')}</script>`;
  const image = recipe.image ? `${appUrl}/api/media/${recipe.image}/display` : null;
  const share = shareTags({
    title: recipe.name,
    description: recipe.description,
    image,
    url: `${appUrl}/recipes/${row.id}`,
    type: 'article',
  });
  return withHead(`${robots}${share}${script}`);
}
