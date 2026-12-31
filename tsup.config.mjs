import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm', 'cjs', 'iife'],
  dts: true,
  sourcemap: true,
  clean: true,
  outDir: 'dist',
  globalName: 'FormulaX',
  minify: false,
  loader: {
    '.png': 'copy',
    '.woff': 'copy',
    '.css': 'copy',
  },
  // Resolve this peer before it is treated as a generic external package.
  noExternal: [/^ckeditor5$/],
  esbuildPlugins: [{
    name: 'ckeditor5-peer-entry',
    setup(build) {
      const format = build.initialOptions.format;
      if (format === 'iife') return;
      // The root is import-only. The public subpath exposes the same peer to Node require.
      const path = format === 'cjs' ? 'ckeditor5/ckeditor5.js' : 'ckeditor5';
      build.onResolve({ filter: /^ckeditor5$/ }, () => ({ path, external: true }));
    },
  }],
  esbuildOptions(options) {
    options.assetNames = '[name]';
  },
});
