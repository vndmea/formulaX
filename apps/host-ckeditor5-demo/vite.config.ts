import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// 阶段四宿主演示页：真实 CKEditor 5 + @formulaxjs/ckeditor5-next 适配器。
// 有意不做源码 alias——两个 workspace 包都按发布形态（dist）解析，
// 与真实宿主消费一致（EDITOR-007「宿主消费探针」口径）。
// 端口 4276 独占，不与编辑器浏览器套件（4275）共环境。
export default defineConfig({
  publicDir: fileURLToPath(new URL('../../packages/formula-fonts/fonts/', import.meta.url)),
  server: {
    host: '127.0.0.1',
    port: 4276,
    strictPort: true,
  },
});
