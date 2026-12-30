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
  esbuildOptions(options) {
    options.assetNames = '[name]';
  },
});
