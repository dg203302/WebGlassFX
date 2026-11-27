import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the built site works under any sub-path (e.g. GitHub Pages).
  base: './',
  resolve: {
    alias: { webglassfx: fileURLToPath(new URL('../src/index.ts', import.meta.url)) },
  },
  build: {
    outDir: '../demo-dist',
    emptyOutDir: true,
  },
});
