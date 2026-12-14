import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { PlannerPage } from '@/pages';
import { plannerSearchSchema } from '@/schemas';

function Planner(): ReactElement {
  return <PlannerPage {...Route.useSearch()} />;
}

export const Route = createFileRoute('/planner')({
  validateSearch: plannerSearchSchema,
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: Planner,
});
