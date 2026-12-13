import { createFileRoute } from '@tanstack/react-router';
import { ConverterPage } from '@/pages';

// No guard: it needs no account and no network.
export const Route = createFileRoute('/convert')({ component: ConverterPage });
