import { describe, expect, it } from 'vitest';
import type { FormulaMatrixEnv, FormulaMatrixNode } from '../src/kernel/types';
import { layoutMatrixNode } from '../src/layout/matrix';
import type { MeasuredLayoutBox } from '../src/layout/types';

const FONT_SIZE = 32;
const COLUMN_GAP = FONT_SIZE * 0.25; // 8
const ROW_GAP = FONT_SIZE * 0.1; // 3.2
const CASES_ROW_GAP = FONT_SIZE * 0.12; // 3.84（R2：cases 族 arraystretch 1.2）
const MARK_WIDTH = FONT_SIZE * 0.3; // 9.6

function makeNode(env: FormulaMatrixEnv, columns: number): FormulaMatrixNode {
  return { type: 'matrix', id: 'm', env, columns, cells: [] };
}

function makeCell(id: string, width: number, height: number): MeasuredLayoutBox {
  return { kind: 'row', nodeId: id, x: 0, y: 0, width, height, ascent: height / 2 };
}

describe('EDITOR-005 matrix/cases grid layout', () => {
  it('matrix 2x2 with uniform cells: one column gap, centered cells, no marks', () => {
    const cells = [
      makeCell('c0', 20, 10),
      makeCell('c1', 20, 10),
      makeCell('c2', 20, 10),
      makeCell('c3', 20, 10),
    ];
    const box = layoutMatrixNode(makeNode('matrix', 2), cells, FONT_SIZE);

    expect(box.kind).toBe('matrix');
    expect(box.nodeId).toBe('m');
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    // 两列各 20 宽 + 单个列间距；无定界符。
    expect(box.width).toBe(2 * 20 + COLUMN_GAP);
    expect(box.height).toBeCloseTo(2 * 10 + ROW_GAP);
    expect(box.ascent).toBeCloseTo((2 * 10 + ROW_GAP) / 2);
    expect(box.marks).toBeUndefined();

    expect(cells[0].x).toBe(0);
    expect(cells[0].y).toBe(0);
    // 居中偏移 (20-20)/2 = 0，第二列起点 = 20 + 8。
    expect(cells[1].x).toBe(20 + COLUMN_GAP);
    expect(cells[1].y).toBe(0);
    expect(cells[2].x).toBe(0);
    expect(cells[2].y).toBeCloseTo(10 + ROW_GAP);
    expect(cells[3].x).toBe(20 + COLUMN_GAP);
    expect(cells[3].y).toBeCloseTo(10 + ROW_GAP);
  });

  it('matrix centers a narrower cell within its column', () => {
    const cells = [
      makeCell('c0', 30, 10),
      makeCell('c1', 20, 10),
      makeCell('c2', 10, 10),
      makeCell('c3', 20, 10),
    ];
    const box = layoutMatrixNode(makeNode('matrix', 2), cells, FONT_SIZE);

    // 列 0 宽 = max(30, 10) = 30。
    expect(box.width).toBe(30 + COLUMN_GAP + 20);
    expect(cells[0].x).toBe(0);
    // 宽 10 的单元格在 30 宽的列内居中：偏移 (30-10)/2。
    expect(cells[2].x).toBe((30 - 10) / 2);
    expect(cells[1].x).toBe(30 + COLUMN_GAP);
    expect(cells[3].x).toBe(30 + COLUMN_GAP);
  });

  it('cases 2x1: left-aligned cells, exactly one left brace mark, markWidth counted once', () => {
    const cells = [makeCell('c0', 20, 10), makeCell('c1', 14, 10)];
    const box = layoutMatrixNode(makeNode('cases', 1), cells, FONT_SIZE);

    // 仅左侧标记：宽度 = markWidth + 列宽（单列无列间距，无右侧标记）。
    expect(box.width).toBeCloseTo(MARK_WIDTH + 20);
    expect(box.marks).toHaveLength(1);
    expect(box.marks![0].role).toBe('delimiter-open');
    expect(box.marks![0].path.startsWith('M ')).toBe(true);
    // 左对齐：两格 x 相同（居中会让较窄的第二格右移 (20-14)/2）。
    expect(cells[0].x).toBeCloseTo(MARK_WIDTH);
    expect(cells[1].x).toBeCloseTo(MARK_WIDTH);
    expect(cells[1].y).toBeCloseTo(10 + CASES_ROW_GAP);
  });

  it('pmatrix 1x2: parenthesis marks on both box edges', () => {
    const cells = [makeCell('c0', 20, 10), makeCell('c1', 20, 10)];
    const box = layoutMatrixNode(makeNode('pmatrix', 2), cells, FONT_SIZE);

    expect(box.height).toBe(10);
    expect(box.width).toBeCloseTo(2 * MARK_WIDTH + 2 * 20 + COLUMN_GAP);
    expect(box.marks).toHaveLength(2);
    const [open, close] = box.marks!;
    expect(open.role).toBe('delimiter-open');
    expect(close.role).toBe('delimiter-close');
    // 内容起点在左标记之后，两列之间有单个列间距。
    expect(cells[0].x).toBeCloseTo(MARK_WIDTH);
    expect(cells[1].x).toBeCloseTo(MARK_WIDTH + 20 + COLUMN_GAP);

    // 标记覆盖整高（y = 0..10）：左标记 x = 0，右标记 x = box.width - markWidth。
    // 圆括号路径 'M inner 1 Q control 5 inner 9'（inner/control 按 delimiterPath 公式）。
    const innerOpen = MARK_WIDTH * 0.84;
    const controlOpen = MARK_WIDTH * -0.12;
    expect(open.path).toBe('M ' + innerOpen + ' 1 Q ' + controlOpen + ' 5 ' + innerOpen + ' 9');
    const closeX = box.width - MARK_WIDTH;
    const innerClose = closeX + MARK_WIDTH * 0.16;
    const controlClose = closeX + MARK_WIDTH * 1.12;
    expect(close.path).toBe('M ' + innerClose + ' 1 Q ' + controlClose + ' 5 ' + innerClose + ' 9');
  });

  it('bmatrix: bracket marks with cornered path shape', () => {
    const cells = [
      makeCell('c0', 20, 10),
      makeCell('c1', 20, 10),
      makeCell('c2', 20, 10),
      makeCell('c3', 20, 10),
    ];
    const box = layoutMatrixNode(makeNode('bmatrix', 2), cells, FONT_SIZE);

    expect(box.width).toBeCloseTo(2 * MARK_WIDTH + 2 * 20 + COLUMN_GAP);
    expect(cells[0].x).toBeCloseTo(MARK_WIDTH);
    expect(box.marks).toHaveLength(2);
    expect(box.marks!.map((mark) => mark.role)).toEqual(['delimiter-open', 'delimiter-close']);
    // 方括号为 H/V 折线（非圆括号的 Q 曲线）。
    expect(box.marks![0].path).toContain('V ');
    expect(box.marks![1].path).toContain('V ');
    expect(box.marks![1].path).not.toContain(' Q ');
  });

  it('row heights differ: row height is the row max, cells vertically centered', () => {
    const cells = [
      makeCell('c0', 20, 12),
      makeCell('c1', 20, 10),
      makeCell('c2', 20, 8),
      makeCell('c3', 20, 6),
    ];
    const box = layoutMatrixNode(makeNode('matrix', 2), cells, FONT_SIZE);

    // 行 0 高 = max(12, 10) = 12，行 1 高 = max(8, 6) = 8。
    expect(box.height).toBeCloseTo(12 + ROW_GAP + 8);
    expect(box.ascent).toBeCloseTo(box.height / 2);
    expect(cells[0].y).toBe(0);
    // 行内垂直居中偏移：(12-10)/2 与 (8-6)/2。
    expect(cells[1].y).toBe((12 - 10) / 2);
    expect(cells[2].y).toBeCloseTo(12 + ROW_GAP);
    expect(cells[3].y).toBeCloseTo(12 + ROW_GAP + (8 - 6) / 2);
  });

  it('children preserve row-major order and reuse the given cell boxes', () => {
    const cells = [
      makeCell('c0', 20, 10),
      makeCell('c1', 20, 10),
      makeCell('c2', 20, 10),
      makeCell('c3', 20, 10),
    ];
    const box = layoutMatrixNode(makeNode('matrix', 2), cells, FONT_SIZE);

    expect(box.kind).toBe('matrix');
    expect(box.children).toHaveLength(4);
    expect(box.children!.map((child) => child.nodeId)).toEqual(['c0', 'c1', 'c2', 'c3']);
    expect(box.children![0]).toBe(cells[0]);
    expect(box.children![3]).toBe(cells[3]);
  });
});
