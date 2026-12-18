import { IconArrowLeft, IconChevronDown } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type FamilyNode, useFamilyTree } from '@/hooks';
import { cn } from '@/lib/utils';

const linkClass = 'rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring';

/** The server sends a flat list, each node naming its parent; this nests it. Nodes keep their order. */
function childrenOf(nodes: readonly FamilyNode[], parentId: string | null): FamilyNode[] {
  return nodes.filter((n: FamilyNode) => n.parentId === parentId);
}

/** One recipe and, under it, the recipes adapted from it. The relation is written out, not only styled. */
function Branch({
  node,
  nodes,
  collapsed,
  toggle,
}: {
  readonly node: FamilyNode;
  readonly nodes: readonly FamilyNode[];
  readonly collapsed: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const kids = childrenOf(nodes, node.id);
  const isCollapsed = collapsed.has(node.id);
  const self = node.relation === 'self';
  const listId = `family-${node.id}`;
  return (
    <li className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-start gap-1 rounded-xl border p-2',
          self ? 'border-primary bg-card' : 'border-border',
        )}
      >
        {kids.length ? (
          <Button
            type="button"
            variant="ghost"
            className="size-11 shrink-0 p-0"
            aria-expanded={!isCollapsed}
            aria-controls={listId}
            aria-label={t(`recipes.family.${isCollapsed ? 'show' : 'hide'}${kids.length === 1 ? 'One' : 'Other'}`, {
              count: kids.length,
              name: node.name,
            })}
            onClick={() => toggle(node.id)}
          >
            <IconChevronDown
              aria-hidden
              className={cn('transition-transform', isCollapsed && '-rotate-90 rtl:rotate-90')}
            />
          </Button>
        ) : (
          <span aria-hidden className="size-11 shrink-0" />
        )}
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-2">
          {self ? (
            <span className="break-words font-medium" aria-current="page">
              {node.name}
            </span>
          ) : (
            <Link to="/recipes/$recipeId" params={{ recipeId: node.id }} className={cn('break-words', linkClass)}>
              {node.name}
            </Link>
          )}
          <p className="text-small text-muted-foreground">
            {t(`recipes.family.${node.relation}`)} · {t('recipes.view.author', { name: node.author.name })}
          </p>
        </div>
      </div>
      {kids.length && !isCollapsed ? (
        <ul id={listId} className="ms-5 flex flex-col gap-2 border-s border-border ps-3">
          {kids.map((k: FamilyNode) => (
            <Branch key={k.id} node={k} nodes={nodes} collapsed={collapsed} toggle={toggle} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function TreeSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {['w-3/4', 'w-2/3', 'w-1/2'].map((w: string) => (
        <SkeletonBlock key={w} className={`h-14 ${w}`} />
      ))}
    </ContentSkeleton>
  );
}

/** A recipe's adaptation family: the recipes it came from above it, what was adapted from it below. */
export function FamilyTreePage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const tree = useFamilyTree(recipeId);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string): void =>
    setCollapsed((prev: ReadonlySet<string>) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const nodes = tree.data?.nodes ?? [];
  return (
    <Page
      title={t('recipes.family.title')}
      before={
        <Button asChild variant="ghost" className="-ms-3 h-11 self-start px-3">
          <Link to="/recipes/$recipeId" params={{ recipeId }}>
            <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
            {t('recipes.history.back')}
          </Link>
        </Button>
      }
    >
      {tree.data ? (
        <>
          <ul className="flex flex-col gap-2" aria-label={t('recipes.family.title')}>
            {childrenOf(nodes, null).map((n: FamilyNode) => (
              <Branch key={n.id} node={n} nodes={nodes} collapsed={collapsed} toggle={toggle} />
            ))}
          </ul>
          {tree.data.truncated ? <p className="text-small text-muted-foreground">{t('recipes.family.more')}</p> : null}
        </>
      ) : tree.error instanceof ApiError && tree.error.status === 404 ? (
        <FormError message={t('recipes.notFound')} />
      ) : tree.error ? (
        <LoadError message={t('recipes.family.loadError')} onRetry={() => void tree.refetch()} />
      ) : (
        <TreeSkeleton />
      )}
    </Page>
  );
}
