import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { index: 'src/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    esbuildOptions(options, { format }) {
      // createRequire accepts an absolute filename. tsup's generic shim also checks the browser document.
      if (format === 'cjs') options.define = { ...options.define, 'import.meta.url': '__filename' };
    },
  },
  { entry: { cli: 'src/cli.ts', worker: 'src/worker.ts' }, format: ['esm'], sourcemap: true },
]);
