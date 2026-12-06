import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { adminGuard } from '@/lib';
import { InstanceSettingsPage } from '@/pages';

export const Route = createFileRoute('/admin/instance')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    adminGuard(context.queryClient),
  component: InstanceSettingsPage,
});
