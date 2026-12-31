import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dialog, formulaToolbarButton } from './helpers';

/**
 * EDITOR-007 AC21–AC24（S4-E01–E04）：首开记录口径——只记录不判过。
 *
 * 依据 ds-flash 执行清单（.qa-dflash/STAGE4-QA-EXECUTION.md）：
 * - `fx:host:modal-open` / `fx:host:modal-first-frame` 标记**缺失**即失败（机制问题）；
 * - 每态 N≥10，报中位数与 p95；**阈值留空待用户**，任何数值不写成通过标准；
 * - E03 测量方法 = 两次 performance.mark 的时间差；E04 记录表 = 附件 JSON + 控制台输出。
 */

const SAMPLES_PER_STATE = 10;

interface OpenMeasurement {
  state: 'cold' | 'hot';
  openMark: number;
  firstFrameMark: number;
  durationMs: number;
}

async function readMarkInterval(page: Page): Promise<{ open: number; firstFrame: number }> {
  const marks = await page.evaluate(() => {
    const open = performance.getEntriesByName('fx:host:modal-open');
    const firstFrame = performance.getEntriesByName('fx:host:modal-first-frame');
    return {
      open: open.length > 0 ? open[open.length - 1].startTime : null,
      firstFrame: firstFrame.length > 0 ? firstFrame[firstFrame.length - 1].startTime : null,
    };
  });
  // 标记缺失 = 机制问题 = 失败（执行清单口径）。
  expect(marks.open, 'fx:host:modal-open mark is missing').not.toBeNull();
  expect(marks.firstFrame, 'fx:host:modal-first-frame mark is missing').not.toBeNull();
  return { open: marks.open as number, firstFrame: marks.firstFrame as number };
}

async function measureOnce(page: Page, state: 'cold' | 'hot'): Promise<OpenMeasurement> {
  await formulaToolbarButton(page, 'a').click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('.formula-editor__surface')).toBeVisible();
  const marks = await readMarkInterval(page);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).not.toBeVisible();
  return {
    state,
    openMark: marks.open,
    firstFrameMark: marks.firstFrame,
    durationMs: marks.firstFrame - marks.open,
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[Math.max(0, index)];
}

function summarize(measurements: OpenMeasurement[]): Record<string, unknown> {
  const durations = measurements.map((entry) => entry.durationMs);
  return {
    count: durations.length,
    medianMs: median(durations),
    p95Ms: percentile95(durations),
  };
}

test('AC21–AC24 冷启与热启首开记录（N≥10，中位数/p95，阈值留空）', async ({ page }, testInfo) => {
  const measurements: OpenMeasurement[] = [];

  // E01 冷启：每次全新页面加载后的首次打开。
  for (let i = 0; i < SAMPLES_PER_STATE; i += 1) {
    await page.goto('/');
    await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
    measurements.push(await measureOnce(page, 'cold'));
  }

  // E02 热启：同一页面内连续开关。
  await page.goto('/');
  await expect(page.locator('#editor-a + .ck-editor').getByRole('button', { name: '公式', exact: true })).toBeVisible();
  for (let i = 0; i < SAMPLES_PER_STATE; i += 1) {
    measurements.push(await measureOnce(page, 'hot'));
  }

  const cold = measurements.filter((entry) => entry.state === 'cold');
  const hot = measurements.filter((entry) => entry.state === 'hot');

  // E03/E04：测量方法（mark 时间差）与记录表（附件 + 控制台）。
  // 只记录不判过：除「标记缺失即失败」外，不对数值做任何阈值断言。
  const report = {
    method: 'performance.getEntriesByName fx:host:modal-open → fx:host:modal-first-frame interval',
    thresholdPolicy: 'record-only; thresholds pending user decision (QA execution checklist)',
    cold: summarize(cold),
    hot: summarize(hot),
    raw: measurements,
  };
  await testInfo.attach('fx-host-first-open-report', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  console.log('[fx-host-first-open]', JSON.stringify({
    cold: report.cold,
    hot: report.hot,
  }));

  // 样本量与方向性健全性：duration 必须可计算（首帧不早于 open 标记）。
  expect(cold.length).toBe(SAMPLES_PER_STATE);
  expect(hot.length).toBe(SAMPLES_PER_STATE);
  for (const entry of measurements) {
    expect(entry.durationMs).toBeGreaterThanOrEqual(0);
  }
});
