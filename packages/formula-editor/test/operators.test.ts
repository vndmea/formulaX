import { describe, expect, it } from 'vitest';
import type { FormulaOperatorNode } from '../src/kernel/types';
import { layoutOperatorNode } from '../src/layout/operators';
import type { FormulaMetrics, MeasuredLayoutBox } from '../src/layout/types';

const FONT_SIZE = 32;

/** 固定度量：width = 字符数 × 字号 × 0.5，height = 字号（'∑'@1.4×字号 → 0.7×宽 / 1.4×高；'lim'@字号 → 1.5×宽）。 */
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize * 0.5, height: style.fontSize }),
};

describe('EDITOR-005 big operator layout', () => {
  it('places \\int limits as right-side scripts around the baseline', () => {
    const node: FormulaOperatorNode = { type: 'operator', id: 'op-int', command: 'int' };
    const subBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sub1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const supBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sup1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const box = layoutOperatorNode(node, subBox, supBox, FONT_SIZE, metrics);

    const glyph = box.children![0];
    const gap = FONT_SIZE * 0.07;
    expect(glyph.text).toBe('∫');
    expect(glyph.kind).toBe('symbol');
    expect(glyph.fontStyle).toBe('normal');
    expect(glyph.fontSize).toBe(FONT_SIZE);
    expect(glyph.width).toBeCloseTo(16);
    expect(glyph.ascent).toBeCloseTo(16);
    expect(glyph.y).toBe(0);
    // 上限在基线之上、下限在基线之下，都在字形右侧。
    expect(supBox.y + supBox.height).toBeLessThanOrEqual(glyph.ascent);
    expect(subBox.y).toBeGreaterThanOrEqual(glyph.ascent);
    expect(supBox.x).toBeGreaterThanOrEqual(glyph.width);
    expect(subBox.x).toBeGreaterThanOrEqual(glyph.width);
    expect(box.width).toBeGreaterThanOrEqual(glyph.width + gap + subBox.width);
    // 固定度量下的精确位置。
    expect(supBox.x).toBeCloseTo(glyph.width + gap);
    expect(supBox.y).toBeCloseTo(glyph.ascent - gap - supBox.height);
    expect(subBox.x).toBeCloseTo(glyph.width + gap);
    expect(subBox.y).toBeCloseTo(glyph.ascent + gap);
    expect(box.kind).toBe('operator');
    expect(box.nodeId).toBe('op-int');
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(box.children).toHaveLength(3);
    expect(box.children![1]).toBe(subBox);
    expect(box.children![2]).toBe(supBox);
    expect(box.width).toBeCloseTo(glyph.width + gap + subBox.width);
    expect(box.height).toBeCloseTo(32);
    expect(box.ascent).toBeCloseTo(16);
  });

  it('stacks centered \\sum limits around the 1.4x glyph', () => {
    const node: FormulaOperatorNode = { type: 'operator', id: 'op-sum', command: 'sum' };
    const subBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sub1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const supBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sup1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const box = layoutOperatorNode(node, subBox, supBox, FONT_SIZE, metrics);

    const glyph = box.children![0];
    const vgap = FONT_SIZE * 0.1;
    expect(glyph.text).toBe('∑');
    expect(glyph.fontSize).toBeCloseTo(FONT_SIZE * 1.4);
    expect(glyph.fontSize).toBeCloseTo(44.8);
    expect(glyph.width).toBeCloseTo(FONT_SIZE * 0.7);
    expect(glyph.height).toBeCloseTo(FONT_SIZE * 1.4);
    // 各项水平居中。
    expect(glyph.x).toBeCloseTo((box.width - glyph.width) / 2);
    expect(subBox.x).toBeCloseTo((box.width - subBox.width) / 2);
    expect(supBox.x).toBeCloseTo((box.width - supBox.width) / 2);
    // 垂直顺序：上限 → 字形 → 下限。
    expect(supBox.y).toBeCloseTo(0);
    expect(glyph.y).toBeCloseTo(supBox.height + vgap);
    expect(subBox.y).toBeCloseTo(glyph.y + glyph.height + vgap);
    expect(box.ascent).toBeCloseTo(glyph.y + glyph.height / 2);
    expect(box.width).toBeCloseTo(FONT_SIZE * 0.7);
    expect(box.height).toBeCloseTo(supBox.height + vgap + glyph.height + vgap + subBox.height);
    expect(box.children).toHaveLength(3);
    expect(box.children![1]).toBe(subBox);
    expect(box.children![2]).toBe(supBox);
  });

  it('renders \\lim upright at full size and ignores a passed sup box', () => {
    const node: FormulaOperatorNode = { type: 'operator', id: 'op-lim', command: 'lim' };
    const subBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sub1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const supBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sup1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const box = layoutOperatorNode(node, subBox, supBox, FONT_SIZE, metrics);

    const glyph = box.children![0];
    const vgap = FONT_SIZE * 0.1;
    expect(glyph.text).toBe('lim');
    expect(glyph.fontSize).toBe(FONT_SIZE);
    expect(glyph.fontStyle).toBe('normal');
    expect(glyph.width).toBeCloseTo(FONT_SIZE * 1.5);
    expect(glyph.y).toBeCloseTo(0);
    // 下限在字形下方并水平居中。
    expect(subBox.y).toBeCloseTo(glyph.y + glyph.height + vgap);
    expect(subBox.y).toBeGreaterThan(glyph.y + glyph.height);
    expect(subBox.x).toBeCloseTo((box.width - subBox.width) / 2);
    expect(box.width).toBeCloseTo(FONT_SIZE * 1.5);
    expect(box.height).toBeCloseTo(FONT_SIZE + vgap + subBox.height);
    expect(box.ascent).toBeCloseTo(FONT_SIZE / 2);
    // 上限位被忽略：不进入 children，也不被定位。
    expect(box.children).toHaveLength(2);
    expect(box.children).not.toContain(supBox);
    expect(supBox.x).toBe(0);
    expect(supBox.y).toBe(0);
  });

  it('measures a bare \\sum as the scaled glyph alone', () => {
    const node: FormulaOperatorNode = { type: 'operator', id: 'op-sum', command: 'sum' };
    const box = layoutOperatorNode(node, undefined, undefined, FONT_SIZE, metrics);

    const glyph = box.children![0];
    expect(glyph.x).toBeCloseTo(0);
    expect(glyph.y).toBeCloseTo(0);
    expect(box.width).toBeCloseTo(glyph.width);
    expect(box.height).toBeCloseTo(glyph.height);
    expect(glyph.width).toBeCloseTo(FONT_SIZE * 0.7);
    expect(glyph.height).toBeCloseTo(FONT_SIZE * 1.4);
    expect(box.ascent).toBeCloseTo(glyph.height / 2);
    expect(box.children).toHaveLength(1);
  });

  it('places a lone \\int sub beside the glyph', () => {
    const node: FormulaOperatorNode = { type: 'operator', id: 'op-int', command: 'int' };
    const subBox: MeasuredLayoutBox = { kind: 'row', nodeId: 'sub1', x: 0, y: 0, width: 10, height: 8, ascent: 4 };
    const box = layoutOperatorNode(node, subBox, undefined, FONT_SIZE, metrics);

    const gap = FONT_SIZE * 0.07;
    expect(box.children).toHaveLength(2);
    expect(box.children![1]).toBe(subBox);
    expect(subBox.x).toBeCloseTo(16 + gap);
    expect(subBox.y).toBeCloseTo(16 + gap);
    expect(box.width).toBeCloseTo(16 + gap + subBox.width);
    expect(box.height).toBeCloseTo(32);
  });
});
