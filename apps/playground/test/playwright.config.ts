import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// PG-01 冒烟：重构分支编辑器在 playground 的挂载与保存/重开往返。
// 结构镜像 apps/host-ckeditor5-demo/test/playwright.config.ts；端口 4277 独占，
// 不与编辑器套件（4275）、宿主演示（4276）共环境。
const port = 4277;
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