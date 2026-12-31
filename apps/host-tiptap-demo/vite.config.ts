import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: fileURLToPath(new URL('../../packages/formula-fonts/fonts/', import.meta.url)),
  server: { host: '127.0.0.1', port: 4277, strictPort: true },
});
