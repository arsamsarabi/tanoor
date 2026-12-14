import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { cn } from 'cn/vite';
import { defineConfig, type Plugin } from 'vite';

// The API in development; compose.dev.yaml points it at the app container.
const apiOrigin = process.env.TANOOR_API_ORIGIN ?? 'http://localhost:3100';

// Files in public/ the shell needs but the bundle does not list: the header logo.
const SHELL_PUBLIC = ['light', 'dark'].flatMap((s) => [96, 192].map((n) => `/images/${s}/logo-hat-${n}.png`));

/**
 * Emits dist/sw.js from src/sw/sw.js with the build id and the precache list filled in: every file the build
 * put under /assets/ (lazy chunks and fonts too, so each route works offline). Build only: there is no worker in dev.
 * The worker itself is never precached, and its id changes with the files, so each deploy installs a fresh shell.
 */
function serviceWorker(): Plugin {
  return {
    name: 'tanoor-service-worker',
    apply: 'build',
    generateBundle(_options, bundle): void {
      const files = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/'))
        .sort()
        .map((f) => `/${f}`);
      const buildId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync(fileURLToPath(new URL('./src/sw/sw.js', import.meta.url)), 'utf8')
        .replace('__BUILD_ID__', buildId)
        .replace('__PRECACHE__', JSON.stringify([...files, ...SHELL_PUBLIC]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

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
    serviceWorker(),
    cn({ full: true, out: 'src/lib/cn-tables.gen.ts', css: 'src/styles/globals.css' }),
  ],
  server: {
    host: true,
    port: 5190,
    strictPort: true,
    // Calendar apps and feed readers use these too.
    proxy: { '/api': apiOrigin, '^/dav(/|$)': apiOrigin, '/.well-known/caldav': apiOrigin, '/feeds/': apiOrigin },
    ...(process.env.CHOKIDAR_USEPOLLING === 'true' && { watch: { usePolling: true } }),
  },
});
