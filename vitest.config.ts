import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Sub-entries import the core as 'webglassfx' (one shared copy when published).
    alias: { webglassfx: fileURLToPath(new URL('./src/index.ts', import.meta.url)) },
  },
  test: { environment: 'happy-dom', include: ['test/**/*.test.{ts,tsx}'], css: true },
});
