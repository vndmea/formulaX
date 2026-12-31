import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export default defineConfig({
  publicDir: path.resolve(rootDir, 'packages/fonts/fonts'),
  resolve: {
    alias: {
      // PG-01：playground 改用重构分支编辑器，直接吃源码（与用户派单一致）。
      '@formulaxjs/core/browser': path.resolve(rootDir, 'packages/core/src/browser.ts'),
      '@formulaxjs/core/readonly': path.resolve(rootDir, 'packages/core/src/readonly.ts'),
      '@formulaxjs/core/numbering/core': path.resolve(rootDir, 'packages/core/src/numbering/core.ts'),
      '@formulaxjs/core/numbering': path.resolve(rootDir, 'packages/core/src/numbering/index.ts'),
      '@formulaxjs/core/toolbar': path.resolve(rootDir, 'packages/core/src/toolbar/index.ts'),
      '@formulaxjs/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
    },
  },
});
