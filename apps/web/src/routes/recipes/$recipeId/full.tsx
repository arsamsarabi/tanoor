import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { FullRecipePage } from '@/pages';

function View(): ReactElement {
  return <FullRecipePage recipeId={Route.useParams().recipeId} />;
}

// Open to anyone who can read the recipe, like cooking mode.
export const Route = createFileRoute('/recipes/$recipeId/full')({ component: View });
