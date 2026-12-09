import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// 阶段四宿主演示页产品套件（AC01–AC29 黑盒，AC20 原生 IME 归 QA N 层）。
// 结构镜像 packages/formula-editor/test/playwright.config.ts；端口 4276 独占，
// webServer 从演示页自身目录启动 vite（吃本目录 vite.config.ts），
// 与编辑器浏览器套件（4275）不共环境。
const port = 4276;
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './e2e',
  outputDir: '../test-results',
  fullyParallel: true,
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    command: 'corepack pnpm exec vite --host 127.0.0.1 --strictPort --port ' + port,
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
