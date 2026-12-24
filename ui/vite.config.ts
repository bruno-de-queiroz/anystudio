import { defineConfig } from 'vitest/config';

/* One classic script for app/index.html. The built file is in git, so the build must give the same bytes every time. */
export default defineConfig(({ mode }) => ({
  // React's test helpers need the development build
  define: mode === 'test' ? {} : { 'process.env.NODE_ENV': '"production"' },
  publicDir: false,
  build: {
    outDir: '../app',
    emptyOutDir: false,
    sourcemap: false,
    minify: true,
    lib: { entry: 'src/index.ts', name: 'UI', formats: ['iife'], fileName: () => 'ui.js' },
  },
}));
