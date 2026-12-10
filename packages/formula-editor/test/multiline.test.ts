import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { layoutMultilineNode, layoutSubstackNode } from '../src/layout/multiline';
import type { FormulaDoc, FormulaMultilineNode, FormulaSubstackNode, MultilineEnv } from '../src/index';
import type { MeasuredLayoutBox } from '../src/layout/types';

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

// 与 matrix-env.test.ts 同口径：单符号宽 = 字号/2、高 = 字号。
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

function makeCell(id: string, width: number, height: number): MeasuredLayoutBox {
  return { kind: 'row', nodeId: id, x: 0, y: 0, width, height, ascent: height / 2 };
}

function makeNode(env: MultilineEnv, extra: Partial<FormulaMultilineNode> = {}): FormulaMultilineNode {
  return { type: 'multiline', id: 'm', env, rows: [], ...extra };
}

describe('5-P9 multiline environments: parse/serialize roundtrip', () => {
  it.each([
    ['\\begin{aligned}a&=b\\\\c&=d\\end{aligned}'],
    ['\\begin{alignedat}{2}a&=b&c&=d\\end{alignedat}'],
    ['\\begin{gather}a\\\\b\\end{gather}'],
    ['\\begin{gather*}a\\\\b\\end{gather*}'],
    ['\\begin{gathered}a\\\\b\\end{gathered}'],
    ['\\begin{split}a&=b\\\\c&=d\\end{split}'],
    ['\\begin{aligned}a&b\\\\c\\end{aligned}'],
    ['\\substack{a\\\\b}'],
    ['\\substack{x\\\\y\\\\z}'],
    ['a+b\\\\c+d'],
    ['\\sum\\substack{a\\\\b}'],
  ])('roundtrips %s verbatim', (source) => {
    expect(serializeFormulaDoc(mustParse(source))).toBe(source);
  });

  it('empty aligned body is a single empty row (emptySingleRow)', () => {
    const node = mustParse('\\begin{aligned}\\end{aligned}').root.children[0];
    if (node?.type !== 'multiline') {
      throw new Error('expected a multiline node');
    }
    expect(node.rows).toHaveLength(1);
    expect(node.rows[0]).toHaveLength(1);
    expect(serializeFormulaDoc(mustParse('\\begin{aligned}\\end{aligned}'))).toBe('\\begin{aligned}\\end{aligned}');
  });

  it('builds the multiline row/cell structure with & as alignment-cell switch', () => {
    const node = mustParse('\\begin{aligned}a&=b\\\\c&=d\\end{aligned}').root.children[0];
    if (node?.type !== 'multiline') {
      throw new Error('expected a multiline node');
    }
    expect(node.rows).toHaveLength(2);
    expect(node.rows.map((rowCells) => rowCells.length)).toEqual([2, 2]);
    // 单元格各是 FormulaRow：首行首格 = [a]，首行次格 = [=, b]。
    expect(node.rows[0][0].children.map((child) => (child.type === 'symbol' ? child.value : child.type))).toEqual(['a']);
    expect(node.rows[0][1].children.map((child) => (child.type === 'symbol' ? child.value : child.type))).toEqual(['=', 'b']);
  });

  it('alignedat stores its positive column-pair argument', () => {
    const node = mustParse('\\begin{alignedat}{2}a&=b&c&=d\\end{alignedat}').root.children[0];
    if (node?.type !== 'multiline') {
      throw new Error('expected a multiline node');
    }
    expect(node.pairs).toBe(2);
    expect(node.env).toBe('alignedat');
  });

  it('substack builds a flat line sequence', () => {
    const node = mustParse('\\substack{a\\\\b}').root.children[0];
    if (node?.type !== 'substack') {
      throw new Error('expected a substack node');
    }
    expect(node.rows).toHaveLength(2);
    expect(node.rows[0].children.map((child) => (child.type === 'symbol' ? child.value : child.type))).toEqual(['a']);
  });

  it('top-level \\\\ becomes an inline cr node between row items', () => {
    const doc = mustParse('a+b\\\\c+d');
    const children = doc.root.children;
    expect(children.map((child) => child.type)).toEqual(['symbol', 'symbol', 'symbol', 'cr', 'symbol', 'symbol', 'symbol']);
  });

  it('insert→save→reimport is stable across the multiline and substack commands', () => {
    const sources = [
      '\\begin{aligned}a&=b\\\\c&=d\\end{aligned}',
      '\\begin{alignedat}{3}a&=b&c&=d&e&=f\\end{alignedat}',
      '\\begin{gather}a\\\\b\\end{gather}',
      '\\begin{gather*}a\\\\b\\end{gather*}',
      '\\begin{gathered}a\\\\b\\end{gathered}',
      '\\begin{split}a&=b\\\\c&=d\\end{split}',
      '\\substack{a\\\\b}',
      'a+b\\\\c+d',
    ];
    for (const source of sources) {
      const session = createKernelSession();
      expect(session.loadLatex(source)).toEqual({ ok: true });
      const saved = session.save();
      if (!saved.ok) {
        throw new Error(`expected ${source} to save: ${JSON.stringify(saved)}`);
      }
      const reparsed = createKernelSession();
      expect(reparsed.loadLatex(saved.latex)).toEqual({ ok: true });
      expect(reparsed.save()).toEqual(saved);
    }
  });
});

describe('5-P9 multiline environments: diagnostics', () => {
  it('gather family is only legal at the top level (display mode)', () => {
    expect(mustFail('{\\begin{gather}a\\end{gather}}')).toEqual({ type: 'unsupported-command', position: 1 });
    expect(mustFail('\\frac{\\begin{split}a&=b\\end{split}}{1}')).toEqual({ type: 'unsupported-command', position: 6 });
  });

  it('alignedat rejects a non-positive-integer column-pair argument at the group start', () => {
    expect(mustFail('\\begin{alignedat}{0}a\\end{alignedat}')).toEqual({ type: 'invalid-character', position: 18 });
    expect(mustFail('\\begin{alignedat}{x}a\\end{alignedat}')).toEqual({ type: 'invalid-character', position: 18 });
    expect(mustFail('\\begin{alignedat}{-1}a\\end{alignedat}')).toEqual({ type: 'invalid-character', position: 18 });
    expect(mustFail('\\begin{alignedat}a\\end{alignedat}')).toEqual({ type: 'invalid-character', position: 17 });
  });

  it('split rejects more than one alignment pair and gather rejects any &', () => {
    expect(mustFail('\\begin{split}a&b&c\\end{split}')).toEqual({ type: 'invalid-character', position: 16 });
    expect(mustFail('\\begin{gather}a&b\\end{gather}')).toEqual({ type: 'invalid-character', position: 15 });
    expect(mustFail('\\begin{alignedat}{1}a&b&c\\end{alignedat}')).toEqual({ type: 'invalid-character', position: 23 });
  });

  it('top-level \\\\ rejects the optional [size] argument but nested \\\\ stays unsupported', () => {
    expect(mustFail('a\\\\[2em]')).toEqual({ type: 'invalid-character', position: 3 });
    expect(mustFail('{\\begin{gather}')).toEqual({ type: 'unsupported-command', position: 1 });
  });
});

describe('5-P9 multiline environments: layout (column alignment + gaps)', () => {
  it('aligned alternates r/l columns with 1em pair gap and 0em inner gap, 0.25em row gap', () => {
    const cells = [
      [makeCell('a', 30, 10), makeCell('b', 20, 10), makeCell('c', 10, 10)],
      [makeCell('d', 30, 10), makeCell('e', 20, 10), makeCell('f', 10, 10)],
    ];
    const box = layoutMultilineNode(makeNode('aligned'), cells, FONT_SIZE);
    // 列 0 宽 30 + 内含 0 + 列 1 宽 20 + 对间 32 + 列 2 宽 10。
    expect(box.width).toBeCloseTo(92);
    const [c0, c1, c2, c3] = box.children ?? [];
    expect(c0.x).toBeCloseTo(0); // 列 0 右对齐（宽 30 格 30）
    expect(c1.x).toBeCloseTo(30); // 列 1 左对齐
    expect(c2.x).toBeCloseTo(82); // 列 2 右对齐
    expect(c1.x - c0.x).toBeCloseTo(30); // 内含 0em
    expect(c2.x - c1.x).toBeCloseTo(52); // 对间 20 + 32
    expect(c3.y - c0.y).toBeCloseTo(10 + 8); // 行距 0.25em
  });

  it('alignedat uses 0em for every column gap (columns = 2×pairs)', () => {
    const cells = [[makeCell('a', 30, 10), makeCell('b', 20, 10), makeCell('c', 10, 10)]];
    const box = layoutMultilineNode(makeNode('alignedat', { pairs: 2 }), cells, FONT_SIZE);
    const [c0, c1, c2] = box.children ?? [];
    expect(c1.x - c0.x).toBeCloseTo(30); // 列 1 左缘 = 列 0 宽 + 0
    expect(c2.x - c1.x).toBeCloseTo(20); // 对间 0em（对比 aligned 的 52）
  });

  it('gather is a single centered column with 0.25em row gap', () => {
    const cells = [[makeCell('a', 30, 10)], [makeCell('b', 10, 10)]];
    const box = layoutMultilineNode(makeNode('gather'), cells, FONT_SIZE);
    expect(box.width).toBeCloseTo(30);
    const [c0, c1] = box.children ?? [];
    expect(c0.x).toBeCloseTo(0);
    expect(c1.x).toBeCloseTo(10); // (30-10)/2 居中
    expect(c1.y - c0.y).toBeCloseTo(18);
  });

  it('substack is a single centered column with 0.05em row gap', () => {
    const node: FormulaSubstackNode = { type: 'substack', id: 's', rows: [] };
    const box = layoutSubstackNode(node, [makeCell('a', 30, 10), makeCell('b', 10, 10)], FONT_SIZE);
    expect(box.width).toBeCloseTo(30);
    const [c0, c1] = box.children ?? [];
    expect(c1.x).toBeCloseTo(10);
    expect(c1.y - c0.y).toBeCloseTo(10 + 1.6); // 行距 0.05em
  });

  it('a leading = in an alignment cell carries its relational spacing (裁定 5 probe a&=b)', () => {
    const inline = layoutFormula(mustParse('a=b'), metrics).root;
    const alignedBox = layoutFormula(mustParse('\\begin{aligned}a&=b\\end{aligned}'), metrics).root.children?.[0];
    if (alignedBox?.kind !== 'multiline') {
      throw new Error('expected a multiline box');
    }
    // `a&=b` 对齐总宽 = `a=b` 行内总宽（空组前缀技巧同义：`=` 两侧间距同值）。
    expect(alignedBox.width).toBeCloseTo(inline.width);
  });
});

describe('5-P9 top-level \\\\ layout', () => {
  it('breaks the root row into two visual lines with a zero-width cr box', () => {
    const { root, lines } = layoutFormula(mustParse('a+b\\\\c+d'), metrics);
    expect(lines).toHaveLength(2);
    const cr = root.children?.find((child) => child.kind === 'cr');
    expect(cr).toBeDefined();
    expect(cr?.width).toBe(0);
  });
});