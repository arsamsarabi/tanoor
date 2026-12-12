import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { CookingPage } from '@/pages';

function View(): ReactElement {
  return <CookingPage recipeId={Route.useParams().recipeId} step={Route.useSearch().step} />;
}

// Open to anyone who can read the recipe (the API answers 404 otherwise); only the notes need an account.
export const Route = createFileRoute('/recipes/$recipeId/cook')({
  validateSearch: (s: Record<string, unknown>): { step?: number | undefined } => ({
    step: Number.isInteger(Number(s.step)) && Number(s.step) >= 1 ? Number(s.step) : undefined,
  }),
  component: View,
});
