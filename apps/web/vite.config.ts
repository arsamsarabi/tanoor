import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { cn } from 'cn/vite';
import { defineConfig } from 'vite';

// The API in development; compose.dev.yaml points it at the app container.
const apiOrigin = process.env.TANOOR_API_ORIGIN ?? 'http://localhost:3100';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    // Generates src/routeTree.gen.ts from src/routes (file-based routing). Must run before react().
    tanstackRouter({ target: 'react' }),
    react(),
    tailwindcss(),
    // Regenerates src/lib/cn-tables.gen.ts, cn's merge tables precompiled with our @theme tokens
    // (text-small, shadow-float, …), so the runtime ships no config compiler. Full tables, not a
    // subset of the classes in use, so a class added later never needs a rebuild to merge right.
    cn({ full: true, out: 'src/lib/cn-tables.gen.ts', css: 'src/styles/globals.css' }),
  ],
  server: {
    host: true,
    port: 5190,
    strictPort: true,
    proxy: { '/api': apiOrigin },
    ...(process.env.CHOKIDAR_USEPOLLING === 'true' && { watch: { usePolling: true } }),
  },
});
