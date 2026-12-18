// A recipe's adaptation family tree for one viewer. The recipe itself must be readable (else not found, like
// every read); the rest is filtered row by row in the repository and shaped by core's buildFamily, which
// drops what the viewer may not see without leaving a trace of it.
import { buildFamily, type Family } from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import { getRecipe } from '@/recipes/recipes-service';

export async function familyTree(db: Db, recipeId: string, viewerId: string | null): Promise<Family> {
  const root = await getRecipe(db, recipeId, viewerId);
  const [author, originals, adaptations] = await Promise.all([
    repo.findAuthor(db, root.ownerUserId),
    repo.findOriginals(db, root.id, viewerId),
    repo.findAdaptations(db, root.id, viewerId),
  ]);
  return buildFamily(
    { id: root.id, name: root.name, author: author ?? { name: '', handle: null } },
    originals,
    adaptations,
  );
}
