import '@/styles/globals.css';
import '@/lib/i18n';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initPalette } from '@/lib/palette';
import { createQueryClient } from '@/lib/query-client';
import { captureInstallPrompt } from '@/services';
import { routeTree } from './routeTree.gen';

// Before the first render, so the page never paints in the wrong palette.
initPalette();

// Chrome offers the install prompt once, early: keep it for the Saved on this device page.
captureInstallPrompt();

// The worker caches the built shell, so it is production only (dev serves unbundled modules). After load,
// so it never competes with the first paint.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((e: unknown) => console.error('sw', e));
  });
}

const queryClient = createQueryClient();
const router = createRouter({ routeTree, context: { queryClient } });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing from index.html');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
