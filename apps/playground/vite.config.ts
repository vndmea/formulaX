import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export default defineConfig({
  publicDir: path.resolve(rootDir, 'packages/formula-fonts/fonts'),
  resolve: {
    alias: {
      // PG-01：playground 改用重构分支编辑器，直接吃源码（与用户派单一致）。
      '@formulaxjs/formula-editor/browser': path.resolve(rootDir, 'packages/formula-editor/src/browser.ts'),
      '@formulaxjs/formula-editor/readonly': path.resolve(rootDir, 'packages/formula-editor/src/readonly.ts'),
      '@formulaxjs/formula-editor/numbering/core': path.resolve(rootDir, 'packages/formula-editor/src/numbering/core.ts'),
      '@formulaxjs/formula-editor/numbering': path.resolve(rootDir, 'packages/formula-editor/src/numbering/index.ts'),
      '@formulaxjs/formula-editor/toolbar': path.resolve(rootDir, 'packages/formula-editor/src/toolbar/index.ts'),
      '@formulaxjs/formula-editor': path.resolve(rootDir, 'packages/formula-editor/src/index.ts'),
    },
  },
});
