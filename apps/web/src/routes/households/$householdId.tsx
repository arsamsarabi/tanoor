import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard } from '@/lib';
import { HouseholdPage } from '@/pages';

function HouseholdRoute(): ReturnType<typeof HouseholdPage> {
  const { householdId } = Route.useParams();
  return <HouseholdPage key={householdId} householdId={householdId} />;
}

export const Route = createFileRoute('/households/$householdId')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: HouseholdRoute,
});
