import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/* One classic script and one style sheet for app/index.html. The built files are in git, so the build must give the same bytes every time. */
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // React's test helpers need the development build
  define: mode === 'test' ? {} : { 'process.env.NODE_ENV': '"production"' },
  publicDir: false,
  test: { setupFiles: ['src/test-setup.ts'], testTimeout: 20_000 }, // whole panoramas are painted, and GitHub's machine is slow
  build: {
    outDir: '../app',
    emptyOutDir: false,
    sourcemap: false,
    minify: true,
    lib: { entry: 'src/main.tsx', name: 'UI', formats: ['iife'], fileName: () => 'ui.js', cssFileName: 'ui' },
  },
}));
