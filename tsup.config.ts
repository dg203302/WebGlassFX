import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Options } from 'tsup';

// Lets `import css from './file.css?raw'` work in the build, like it does in Vite/Vitest.
const rawPlugin: NonNullable<Options['esbuildPlugins']>[number] = {
  name: 'raw',
  setup(build) {
    // Keep "?raw" on the path so tsup's own .css handling does not also pick the file up.
    build.onResolve({ filter: /\?raw$/ }, (args) => ({
      path: `${resolve(args.resolveDir, args.path.replace(/\?raw$/, ''))}?raw`,
      namespace: 'raw',
    }));
    build.onLoad({ filter: /.*/, namespace: 'raw' }, async (args) => ({
      contents: await readFile(args.path.replace(/\?raw$/, ''), 'utf8'),
      loader: 'text',
    }));
  },
};

export default defineConfig([
  {
    entry: { index: 'src/index.ts', element: 'src/element/index.ts', react: 'src/react/index.tsx' },
    format: ['esm', 'cjs'],
    // Sub-entries share the core through the package name instead of each bundling a copy.
    external: ['webglassfx', 'react', 'react-dom'],
    dts: false, // types come from tsc (see tsconfig.build.json)
    clean: true,
    sourcemap: true,
    target: 'es2020',
    esbuildPlugins: [rawPlugin],
  },
  {
    // <script src> build: window.WebGlassFX, registers every custom element.
    entry: { webglassfx: 'src/cdn.ts' },
    format: ['iife'],
    globalName: 'WebGlassFX',
    minify: true,
    target: 'es2020',
    esbuildPlugins: [rawPlugin],
  },
  {
    // Same, as a single ES module for `import … from 'https://…/webglassfx.module.js'` (no bundler needed).
    entry: { 'webglassfx.module': 'src/cdn.ts' },
    format: ['esm'],
    outExtension: () => ({ js: '.js' }),
    minify: true,
    target: 'es2020',
    esbuildPlugins: [rawPlugin],
  },
]);
