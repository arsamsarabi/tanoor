// A recipe's adaptation family tree, shaped for one viewer. schema.org has no term for a whole lineage, only
// `isBasedOn` between one recipe and the one it came from, so each node names that parent through `parentId`.
//
// Leak safety: the database hands over every recipe on the way down, marked readable or not, and nothing
// about an unreadable one survives this function. A readable adaptation whose parent the viewer may not see
// is re-attached to its nearest readable ancestor (the recipe whose tree it is, at worst), as an ordinary
// adaptation: the tree does not show that a recipe is missing. Caps count readable nodes only, so a hidden
// subtree never changes `truncated` or the number of nodes.

/** Generations of adaptations below a recipe, and ancestors above it, one request walks. */
export const MAX_DESCENDANT_DEPTH = 6;
export const MAX_ANCESTOR_DEPTH = 20;
/** Nodes in one response, the recipe itself and its ancestors included. */
export const MAX_FAMILY_NODES = 200;

export type FamilyRelation = 'ancestor' | 'self' | 'adaptation';

export interface FamilyNode {
  id: string;
  name: string;
  author: { name: string; handle: string | null };
  /** The nearest readable recipe this one is based on; null at the top of the tree. */
  parentId: string | null;
  relation: FamilyRelation;
}

export interface Family {
  /** Ancestors from the top down, then the recipe itself, then its adaptations breadth first. */
  nodes: FamilyNode[];
  /** More readable recipes exist than the caps let through. */
  truncated: boolean;
}

/** One step of the walk, `depth` generations from the recipe. Details are set only when the viewer may see it. */
export interface WalkRow {
  id: string;
  /** The recipe it is based on, readable or not. Null for the top. */
  parentId: string | null;
  depth: number;
  details: { name: string; author: FamilyNode['author']; dateCreated: Date } | null;
}

/**
 * `ancestors` are the recipes above `root`, nearest first (depth 1 is its parent). `descendants` are the
 * recipes below it in any order. Both walks run one generation past the caps so overflow can be told apart
 * from an empty edge.
 */
export function buildFamily(
  root: Pick<FamilyNode, 'id' | 'name' | 'author'>,
  ancestors: readonly WalkRow[],
  descendants: readonly WalkRow[],
): Family {
  const up = ancestors.filter((a) => a.details);
  const keptUp = up.filter((a) => a.depth <= MAX_ANCESTOR_DEPTH).sort((a, b) => b.depth - a.depth);
  let truncated = up.length > keptUp.length;

  const nodes: FamilyNode[] = keptUp.map((a, i) => ({
    id: a.id,
    name: a.details?.name ?? '',
    author: a.details?.author ?? { name: '', handle: null },
    parentId: keptUp[i - 1]?.id ?? null,
    relation: 'ancestor',
  }));
  nodes.push({ ...root, parentId: keptUp.at(-1)?.id ?? null, relation: 'self' });

  const byId = new Map(descendants.map((d) => [d.id, d]));
  const nearestReadable = (row: WalkRow): string => {
    let parent = row.parentId ? byId.get(row.parentId) : undefined;
    while (parent && !parent.details) parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    // Not in the walk, so it is the root: the walk starts at the root's children.
    return parent?.id ?? root.id;
  };
  // A loop in the data (the API cannot make one) must not show a recipe twice.
  const seen = new Set([root.id, ...keptUp.map((a) => a.id)]);
  const down = descendants.filter((d) => d.details && !seen.has(d.id));
  const inDepth = down.filter((d) => d.depth <= MAX_DESCENDANT_DEPTH);
  if (inDepth.length < down.length) truncated = true;
  // A parent is always one generation or more above its adaptation, so keeping the first nodes keeps its parent.
  const ordered = inDepth.sort(
    (a, b) =>
      a.depth - b.depth ||
      (a.details?.dateCreated.getTime() ?? 0) - (b.details?.dateCreated.getTime() ?? 0) ||
      a.id.localeCompare(b.id),
  );
  const room = Math.max(0, MAX_FAMILY_NODES - nodes.length);
  if (ordered.length > room) truncated = true;
  for (const d of ordered.slice(0, room)) {
    nodes.push({
      id: d.id,
      name: d.details?.name ?? '',
      author: d.details?.author ?? { name: '', handle: null },
      parentId: nearestReadable(d),
      relation: 'adaptation',
    });
  }
  return { nodes, truncated };
}
