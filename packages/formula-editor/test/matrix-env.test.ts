import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { layoutMatrixNode } from '../src/layout/matrix';
import type { FormulaDoc, FormulaMatrixNode } from '../src/index';
import type { FormulaLayoutBox, MeasuredLayoutBox } from '../src/layout/types';

const FONT_SIZE = 32;

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return { type: result.diagnostics[0].type, position: result.diagnostics[0].position };
}

function matrixOf(doc: FormulaDoc): FormulaMatrixNode {
  const node = doc.root.children[0];
  if (node?.type !== 'matrix') {
    throw new Error('expected a matrix node at root');
  }
  return node;
}

// 与 phase-three.test.ts 同口径：单符号宽 = 字号/2、高 = 字号。
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

// layoutFormula 返回 root 根行盒子，矩阵是其唯一子盒（root.children[0]）。
function laidOutMatrix(source: string): FormulaLayoutBox {
  const { root } = layoutFormula(mustParse(source), metrics);
  const matrix = root.children?.[0];
  if (matrix?.kind !== 'matrix') {
    throw new Error('expected a matrix box at root.children[0]');
  }
  return matrix;
}

describe('5-P8 matrix environments: parse/serialize roundtrip', () => {
  it.each([
    // 新基名三种（定界符随基名）。
    ['\\begin{Bmatrix}a&b\\\\c&d\\end{Bmatrix}'],
    ['\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}'],
    ['\\begin{Vmatrix}a&b\\\\c&d\\end{Vmatrix}'],
    // * 变体六种（可选取参 [l|c|r]）。
    ['\\begin{matrix*}[r]a&b\\\\c&d\\end{matrix*}'],
    ['\\begin{pmatrix*}[r]a&b\\\\c&d\\end{pmatrix*}'],
    ['\\begin{bmatrix*}[r]a&b\\\\c&d\\end{bmatrix*}'],
    ['\\begin{Bmatrix*}[r]a&b\\\\c&d\\end{Bmatrix*}'],
    ['\\begin{vmatrix*}[r]a&b\\\\c&d\\end{vmatrix*}'],
    ['\\begin{Vmatrix*}[r]a&b\\\\c&d\\end{Vmatrix*}'],
    ['\\begin{Bmatrix*}[c]a&b\\end{Bmatrix*}'],
    // cases 变体三种。
    ['\\begin{dcases}a&b\\\\c&d\\end{dcases}'],
    ['\\begin{drcases}a&b\\\\c&d\\end{drcases}'],
    ['\\begin{rcases}a&b\\\\c&d\\end{rcases}'],
    // smallmatrix。
    ['\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}'],
    // array（必选列规格；| solid、: dashed）。
    ['\\begin{array}{c|c}a&b\\\\c&d\\end{array}'],
    ['\\begin{array}{c:c}a&b\\\\c&d\\end{array}'],
    ['\\begin{array}{lcr}a&b&c\\end{array}'],
    // \\cr 及其与 \\ 混用（保拼写）。
    ['\\begin{matrix}a\\cr b\\end{matrix}'],
    ['\\begin{matrix}a\\\\b\\cr c\\end{matrix}'],
    // \\hline / \\hdashline（保拼写与顺序）。
    ['\\begin{matrix}\\hline a\\\\\\hdashline b\\end{matrix}'],
    ['\\begin{matrix}a\\\\\\hline\\end{matrix}'],
  ])('roundtrips %s verbatim', (source) => {
    expect(serializeFormulaDoc(mustParse(source))).toBe(source);
  });

  it('starred env stores align only when the optional argument is present', () => {
    expect(matrixOf(mustParse('\\begin{matrix*}[r]a\\end{matrix*}')).align).toBe('r');
    expect(matrixOf(mustParse('\\begin{matrix*}a\\end{matrix*}')).align).toBeUndefined();
  });

  it('array stores the raw column spec and its column count', () => {
    const node = matrixOf(mustParse('\\begin{array}{c|c:c}a&b&c\\end{array}'));
    expect(node.colSpec).toBe('c|c:c');
    expect(node.columns).toBe(3);
    expect(node.hlines).toBeUndefined();
  });

  it('\\hline / \\hdashline map to row-boundary marks, \\cr to a row separator', () => {
    const node = matrixOf(mustParse('\\begin{matrix}\\hline a\\\\\\hdashline b\\cr c\\end{matrix}'));
    expect(node.hlines).toEqual([['hline'], ['hdashline'], [], []]);
    expect(node.rowSeparators).toEqual(['linebreak', 'cr']);
  });

  it('trailing line mark after \\\\ forms a preserved pure-line row', () => {
    const node = matrixOf(mustParse('\\begin{matrix}a\\\\\\hline\\end{matrix}'));
    // 保留纯行行：hlines 跨 3 界（2 行），且第二行为空行未折叠（cells 长度 2）。
    expect(node.hlines).toEqual([[], ['hline'], []]);
    expect(node.columns).toBe(1);
    expect(node.cells).toHaveLength(2);
  });
});

describe('5-P8 matrix environments: diagnostics', () => {
  it.each([
    ['\\begin{pmatrix*}[q]a\\end{pmatrix*}', 'invalid-character', 17],
    ['\\begin{array}{q}a\\end{array}', 'invalid-character', 14],
    ['\\begin{array}{c@{}c}a&b\\end{array}', 'invalid-character', 15],
    ['\\begin{array}{c}a&b\\end{array}', 'invalid-character', 17],
    ['\\begin{array}q\\end{array}', 'invalid-character', 13],
    ['a\\cr b', 'unsupported-command', 1],
    ['\\hline a', 'unsupported-command', 0],
    ['\\begin{matrix}a\\hline b\\end{matrix}', 'invalid-character', 15],
  ])('rejects %s as %s@%d', (source, type, position) => {
    expect(mustFail(source)).toEqual({ type, position });
  });
});

describe('5-P8 matrix environments: layout metrics (688px grid from KaTeX)', () => {
  it('matrix keeps 0.25em column gap / 0.1em row gap', () => {
    const matrix = laidOutMatrix('\\begin{matrix}a&b\\\\c&d\\end{matrix}');
    // 两列各 16 宽 + 单个 8px 列距；两行各 32 高 + 单个 3.2px 行距。
    expect(matrix.width).toBeCloseTo(40);
    expect(matrix.height).toBeCloseTo(67.2);
    const [c0, c1, c2] = matrix.children ?? [];
    expect(c1.x - c0.x).toBeCloseTo(24);
    expect(c2.y - c0.y).toBeCloseTo(35.2);
  });

  it('cases uses 1em postgap after the first column and 0.12em row gap', () => {
    const matrix = laidOutMatrix('\\begin{cases}a&b\\\\c&d\\end{cases}');
    // 左花括号 9.6px + 两列（16+16）+ 首列后 32px postgap。
    expect(matrix.width).toBeCloseTo(9.6 + 16 + 32 + 16);
    expect(matrix.height).toBeCloseTo(32 + 3.84 + 32);
    const [c0, c1, c2] = matrix.children ?? [];
    expect(c0.x).toBeCloseTo(9.6);
    expect(c1.x - c0.x).toBeCloseTo(16 + 32);
    expect(c2.y - c0.y).toBeCloseTo(35.84);
    expect(matrix.marks?.map((mark) => mark.role)).toEqual(['delimiter-open']);
  });

  it('smallmatrix uses 0.7x cell font, 0.2778em column gap of cell font, 0.05em row gap of base', () => {
    const matrix = laidOutMatrix('\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}');
    // 单元格 22.4px 宽 11.2/高 22.4；列距 0.2778×22.4；行距 0.05×32。
    expect(matrix.width).toBeCloseTo(11.2 + 6.22272 + 11.2);
    expect(matrix.height).toBeCloseTo(22.4 + 1.6 + 22.4);
    expect(matrix.marks).toBeUndefined();
  });

  it('array adds 0.25em outer hskip on both sides plus a solid vline at `|`', () => {
    const matrix = laidOutMatrix('\\begin{array}{c|c}a&b\\\\c&d\\end{array}');
    // 外沿 hskip 8 + 两列 16/16 + 列距 8。
    expect(matrix.width).toBeCloseTo(8 + 16 + 8 + 16 + 8);
    const [c0, c1] = matrix.children ?? [];
    expect(c0.x).toBeCloseTo(8);
    expect(c1.x - c0.x).toBeCloseTo(24);
    const roles = matrix.marks?.map((mark) => mark.role) ?? [];
    expect(roles).toEqual(['vline']);
    const vline = matrix.marks?.[0];
    expect(vline?.dashed).toBeUndefined();
    expect(vline?.strokeWidth).toBeCloseTo(32 * 0.04);
  });

  it('array `:` separator renders a dashed vline', () => {
    const matrix = laidOutMatrix('\\begin{array}{c:c}a&b\\end{array}');
    const vline = matrix.marks?.[0];
    expect(vline?.role).toBe('vdashline');
    expect(vline?.dashed).toBe(true);
  });

  it('matrix hline renders a solid full-width mark, hdashline a dashed one', () => {
    const matrix = laidOutMatrix('\\begin{matrix}\\hline a\\\\\\hdashline b\\end{matrix}');
    const roles = matrix.marks?.map((mark) => mark.role) ?? [];
    expect(roles).toEqual(['hline', 'hdashline']);
    const [top, mid] = matrix.marks ?? [];
    expect(top.strokeWidth).toBeCloseTo(32 * 0.04);
    expect(top.dashed).toBeUndefined();
    expect(mid.dashed).toBe(true);
  });
});

describe('5-P8 matrix environments: column alignment', () => {
  function makeCell(id: string, width: number, height: number): MeasuredLayoutBox {
    return { kind: 'row', nodeId: id, x: 0, y: 0, width, height, ascent: height / 2 };
  }
  function makeNode(env: FormulaMatrixNode['env'], columns: number, extra: Partial<FormulaMatrixNode> = {}): FormulaMatrixNode {
    return { type: 'matrix', id: 'm', env, columns, cells: [], ...extra };
  }

  it('star align [r] right-aligns every column; [l] left-aligns', () => {
    const cells = [makeCell('c0', 30, 10), makeCell('c1', 10, 10)];
    const right = layoutMatrixNode(makeNode('matrix*', 2, { align: 'r' }), cells, FONT_SIZE);
    expect(right.children?.[0].x).toBeCloseTo(30 - 30); // 列 0 宽 30，格宽 30 → 0
    expect(right.children?.[1].x).toBeCloseTo(30 + 8 + (10 - 10)); // 列 1 宽 10，格宽 10 → 右对齐 0 偏移
    const leftCells = [makeCell('c0', 30, 10), makeCell('c1', 10, 10)];
    const left = layoutMatrixNode(makeNode('matrix*', 2, { align: 'l' }), leftCells, FONT_SIZE);
    expect(left.children?.[0].x).toBe(0);
    expect(left.children?.[1].x).toBeCloseTo(30 + 8);
  });

  it('array column spec aligns per column (r then l)', () => {
    const cells = [makeCell('c0', 30, 10), makeCell('c1', 30, 10)];
    const box = layoutMatrixNode(makeNode('array', 2, { colSpec: 'rl' }), cells, FONT_SIZE);
    // array 外沿 hskip 8；列 0 右对齐、列 1 左对齐。
    const c0 = box.children?.[0];
    const c1 = box.children?.[1];
    expect(c0?.x).toBeCloseTo(8 + (30 - 30));
    expect(c1?.x).toBeCloseTo(8 + 30 + 8);
  });

  it('rcases draws a right brace, dcases a left brace', () => {
    const cells = [makeCell('c0', 20, 10)];
    const left = layoutMatrixNode(makeNode('dcases', 1), cells, FONT_SIZE);
    expect(left.marks?.map((mark) => mark.role)).toEqual(['delimiter-open']);
    const right = layoutMatrixNode(makeNode('rcases', 1), [makeCell('c0', 20, 10)], FONT_SIZE);
    expect(right.marks?.map((mark) => mark.role)).toEqual(['delimiter-close']);
  });

  it('Bmatrix/vmatrix/Vmatrix draw matching left/right delimiters', () => {
    const cells = () => [makeCell('c0', 20, 10), makeCell('c1', 20, 10)];
    expect(layoutMatrixNode(makeNode('Bmatrix', 2), cells(), FONT_SIZE).marks?.map((m) => m.role))
      .toEqual(['delimiter-open', 'delimiter-close']);
    expect(layoutMatrixNode(makeNode('vmatrix', 2), cells(), FONT_SIZE).marks?.map((m) => m.role))
      .toEqual(['delimiter-open', 'delimiter-close']);
    expect(layoutMatrixNode(makeNode('Vmatrix', 2), cells(), FONT_SIZE).marks?.map((m) => m.role))
      .toEqual(['delimiter-open', 'delimiter-close']);
  });
});