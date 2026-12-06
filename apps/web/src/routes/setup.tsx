import { createFileRoute } from '@tanstack/react-router';
import { SetupPage } from '@/pages';

export const Route = createFileRoute('/setup')({ component: SetupPage });
