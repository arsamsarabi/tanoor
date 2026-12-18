// The Open Graph and Twitter tags a chat app or social site reads to preview a shared link. Everything that
// goes into an attribute comes from a cook's own text, so it is escaped here and nowhere else.

const escapeAttr = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const DESCRIPTION_MAX = 200;

/** Plain text of at most 200 characters, cut at a word where it can be. */
const shorten = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= DESCRIPTION_MAX) return flat;
  const cut = flat.slice(0, DESCRIPTION_MAX - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), DESCRIPTION_MAX / 2))}…`;
};

export function shareTags(page: {
  title: string;
  description: string | null;
  image: string | null;
  url: string;
  type: 'article' | 'profile';
}): string {
  const tags: [string, string][] = [
    ['og:type', page.type],
    ['og:title', page.title],
    ['og:url', page.url],
    ['twitter:card', page.image ? 'summary_large_image' : 'summary'],
  ];
  if (page.description) tags.push(['og:description', shorten(page.description)]);
  if (page.image) tags.push(['og:image', page.image]);
  return tags.map(([name, content]) => `<meta property="${name}" content="${escapeAttr(content)}">`).join('');
}
