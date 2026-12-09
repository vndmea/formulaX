import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc } from '../src/index';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * 5-P3 批次二第一包：分数变体（\dfrac/\tfrac）与显式限位（\limits/\nolimits）。
 *
 * 语义不同的显式变体命令按导入拼写保存，不折叠为 \frac（EDITOR-008）；
 * \dfrac 强制 display 档、\tfrac 强制 text 档，档位字号差异为断言点。
 * text 档字号比例 0.7 为草案拟值待 QA 核准（display 档 1.0× 与既有 \frac 一致）。
 * \limits/\nolimits 覆盖运算符默认限位模式（\limits→上下堆叠、\nolimits→右侧）。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number; message: string } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return result.diagnostics[0];
}

/** 固定度量：width = fontSize/2（单字符）、height = fontSize。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

function firstBox(source: string): FormulaLayoutBox {
  const { root } = layoutFormula(mustParse(source), metrics);
  const box = root.children?.[0];
  if (!box) {
    throw new Error('expected a root child box for ' + source);
  }
  return box;
}

describe('5-P3 分数变体 \\dfrac / \\tfrac', () => {
  it('parses dfrac/tfrac to a frac node with the forced style, frac stays unstyled', () => {
    expect(mustParse('\\dfrac{a}{b}').root.children[0]).toMatchObject({ type: 'frac', style: 'display' });
    expect(mustParse('\\tfrac{a}{b}').root.children[0]).toMatchObject({ type: 'frac', style: 'text' });
    const plain = mustParse('\\frac{a}{b}').root.children[0];
    expect(plain).toMatchObject({ type: 'frac' });
    expect(plain).not.toHaveProperty('style');
  });

  it('roundtrips each fraction variant keeping its own spelling', () => {
    expect(serializeFormulaDoc(mustParse('\\dfrac{a}{b}'))).toBe('\\dfrac{a}{b}');
    expect(serializeFormulaDoc(mustParse('\\tfrac{a}{b}'))).toBe('\\tfrac{a}{b}');
    expect(serializeFormulaDoc(mustParse('\\frac{a}{b}'))).toBe('\\frac{a}{b}');
    // 不折叠：显式变体保持拼写，不塌成 \frac。
    expect(serializeFormulaDoc(mustParse('\\tfrac{a}{b}'))).not.toBe('\\frac{a}{b}');
    expect(serializeFormulaDoc(mustParse('\\dfrac{a}{b}'))).not.toBe('\\frac{a}{b}');
  });

  it('lays out text style at the reduced draft size, display style at full size', () => {
    const textNum = firstBox('\\tfrac{a}{b}').children?.[0].children?.[0];
    const displayNum = firstBox('\\dfrac{a}{b}').children?.[0].children?.[0];
    expect(textNum?.fontSize).toBeCloseTo(32 * 0.7, 5); // 草案拟值待 QA 核准
    expect(displayNum?.fontSize).toBe(32);
    expect(textNum!.fontSize!).toBeLessThan(displayNum!.fontSize!);
  });
});

describe('5-P3 显式限位 \\limits / \\nolimits', () => {
  it('parses a \\limits suffix onto an operator', () => {
    const node = mustParse('\\sum\\limits_{i=1}^{n}').root.children[0];
    expect(node).toMatchObject({ type: 'operator', command: 'sum', limits: 'limits' });
  });

  it('parses a \\nolimits suffix onto an operator', () => {
    const node = mustParse('\\int\\nolimits_{a}^{b}').root.children[0];
    expect(node).toMatchObject({ type: 'operator', command: 'int', limits: 'nolimits' });
  });

  it('roundtrips operators with a limits suffix keeping spelling and order', () => {
    expect(serializeFormulaDoc(mustParse('\\sum\\limits_{i=1}^{n}'))).toBe('\\sum\\limits_{i=1}^{n}');
    expect(serializeFormulaDoc(mustParse('\\int\\nolimits_{a}^{b}'))).toBe('\\int\\nolimits_{a}^{b}');
    expect(serializeFormulaDoc(mustParse('\\lim\\limits_{x\\to0}'))).toBe('\\lim\\limits_{x\\to0}');
    // 未给后缀时不输出，仍按默认拼写。
    expect(serializeFormulaDoc(mustParse('\\sum_{i=1}^{n}'))).toBe('\\sum_{i=1}^{n}');
  });

  it('reports misplaced or repeated limits/nolimits as missing-base with a position', () => {
    expect(mustFail('\\limits')).toMatchObject({ type: 'missing-base', position: 0 });
    expect(mustFail('a\\nolimits')).toMatchObject({ type: 'missing-base', position: 1 });
    // 重复后缀：第二个 \limits 落在行内非运算符处，报 missing-base。
    expect(mustFail('\\sum\\limits\\limits_{i}')).toMatchObject({ type: 'missing-base', position: 11 });
  });

  it('overrides the default limits mode in layout', () => {
    // \sum 默认上下堆叠；\nolimits 强制右侧。
    const side = firstBox('\\sum\\nolimits_{i}');
    const sideGlyph = side.children![0];
    const sideSub = side.children![1];
    expect(sideSub.x).toBeGreaterThanOrEqual(sideGlyph.x + sideGlyph.width);

    const stacked = firstBox('\\sum_{i}');
    const stackedGlyph = stacked.children![0];
    const stackedSub = stacked.children![1];
    expect(stackedSub.y).toBeGreaterThan(stackedGlyph.y + stackedGlyph.height);

    // \int 默认右侧；\limits 强制上下堆叠。
    const forced = firstBox('\\int\\limits_{a}');
    const forcedGlyph = forced.children![0];
    const forcedSub = forced.children![1];
    expect(forcedSub.y).toBeGreaterThan(forcedGlyph.y + forcedGlyph.height);
  });
});