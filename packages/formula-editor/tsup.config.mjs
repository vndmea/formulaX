import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    layout: 'src/layout/index.ts',
    browser: 'src/browser.ts',
    readonly: 'src/readonly.ts',
    svg: 'src/svg/index.ts',
    mathml: 'src/mathml/index.ts',
    toolbar: 'src/toolbar/index.ts',
    host: 'src/host/index.ts',
    numbering: 'src/numbering/index.ts',
    'numbering/core': 'src/numbering/core.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  outDir: 'dist',
  minify: false,
});
