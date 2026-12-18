// The cook's page for link previews: the built index.html with Open Graph tags in its head, only when a
// visitor could open the page (it is on, and the instance lets visitors into Explore).
import { type Db, repo } from '@tanoor/db';
import { shareTags } from '@/recipes/share-tags';
import { exploreOpenTo } from '@/search';

export async function profilePage(db: Db, html: string, handle: string, appUrl: string): Promise<string> {
  if (!html.includes('</head>')) return html;
  const found = await repo.findPublicProfile(db, handle.toLowerCase());
  if (!found || !(await exploreOpenTo(db, null))) return html;
  const tags = shareTags({
    title: found.name,
    description: found.bio || null,
    image: found.image ? `${appUrl}/api/media/${found.image}/thumb` : null,
    url: `${appUrl}/u/${found.handle}`,
    type: 'profile',
  });
  return html.replace('</head>', () => `${tags}</head>`);
}
