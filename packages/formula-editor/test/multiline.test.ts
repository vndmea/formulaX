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

describe('T7-A numbered environments and hard line breaks', () => {
  const latex = String.raw;
  type Box = ReturnType<typeof layoutFormula>['root'];

  function boxes(root: Box): Box[] {
    return [root, ...(root.children ?? []).flatMap(boxes)];
  }

  function bodyBoxes(root: Box): Box[] {
    if (root.kind === 'equationNumber') {
      return [];
    }
    return [root, ...(root.children ?? []).flatMap(bodyBoxes)];
  }

  function layout(source: string) {
    return layoutFormula(mustParse(source), metrics, { fontSize: FONT_SIZE });
  }

  function labels(root: Box) {
    return boxes(root)
      .filter((box) => box.kind === 'equationNumber')
      .sort((left, right) => left.y - right.y)
      .map((box) => ({
        box,
        text: boxes(box)
          .filter((child) => child.text !== undefined)
          .sort((left, right) => left.x - right.x)
          .map((child) => child.text)
          .join(''),
      }));
  }

  function expectStableSave(source: string, expected = source): void {
    const editor = createKernelSession();
    expect(editor.loadLatex(source)).toEqual({ ok: true });
    const saved = editor.save();
    expect(saved).toEqual({ ok: true, latex: expected });
    if (!saved.ok) {
      throw new Error('fixture must save successfully');
    }
    const reopened = createKernelSession();
    expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
    expect(reopened.save()).toEqual(saved);
  }

  function multiline(source: string): FormulaMultilineNode {
    const node = mustParse(source).root.children[0];
    if (node?.type !== 'multiline') {
      throw new Error('fixture must contain a multiline environment');
    }
    return node;
  }

  // A01–A12 each have an independent accepted spelling and a save/reopen check.
  it.each([
    ['A01 align', latex`\begin{align}a&=b\\[0.5em]c&=d\end{align}`],
    ['A02 align*', latex`\begin{align*}a&=b\\c&=d\tag{X}\end{align*}`],
    ['A03 alignat', latex`\begin{alignat}{2}a&=b&c&=d\\e&=f\end{alignat}`],
    ['A04 alignat*', latex`\begin{alignat*}{2}a&=b&c&=d\tag*{X}\end{alignat*}`],
    ['A05 equation', latex`\begin{equation}a^{2}+b^{2}=c^{2}\end{equation}`],
    ['A06 equation*', latex`\begin{equation*}\begin{aligned}a&=b\\c&=d\end{aligned}\end{equation*}`],
    ['A07 nonumber', latex`\begin{align}a&=b\nonumber\\c&=d\end{align}`],
    ['A08 notag', latex`\begin{equation}x\notag\end{equation}`],
    ['A09 tag', latex`\tag{3.1c}a^{2}+b^{2}=c^{2}`],
    ['A10 tag*', latex`\tag*{3.1c}a^{2}+b^{2}=c^{2}`],
    ['A11 backslash', latex`a\\b`],
    ['A12 newline', latex`a\newline b`],
  ])('%s preserves the source spelling through save and reopen', (_id, source) => {
    expectStableSave(source);
  });

  it('numbers only eligible align rows and treats an explicit label as independent of control order', () => {
    const sources = [
      latex`\begin{align}a&=b\\c&=d\notag\\e&=f\tag{X}\nonumber\\g&=h\end{align}`,
      latex`\begin{align}a&=b\\c&=d\notag\\e&=f\nonumber\tag{X}\\g&=h\end{align}`,
    ];
    for (const source of sources) {
      const { root } = layout(source);
      const equalSigns = boxes(root).filter((box) => box.text === '=');
      const rendered = labels(root);
      expect(rendered.map(({ text }) => text)).toEqual(['(1)', '(X)', '(2)']);
      expect(new Set(equalSigns.map((box) => box.x)).size).toBe(1);
      expect(equalSigns).toHaveLength(4);
      for (const [labelIndex, rowIndex] of [0, 2, 3].entries()) {
        const { box } = rendered[labelIndex];
        const equalSign = equalSigns[rowIndex];
        expect(box.x).toBeGreaterThan(equalSign.x + equalSign.width);
        expect(box.y + box.height / 2).toBeCloseTo(equalSign.y + equalSign.height / 2);
      }
    }
  });

  it('keeps a row label outside an infix fraction when saving and reopening', () => {
    expectStableSave(latex`a\over b\tag{X}`, latex`{a\over b}\tag{X}`);
  });

  it.each([
    latex`\color{red}a\tag{X}`,
    latex`\bf a\tag{X}`,
  ])('keeps numbering outside the formatting scope of %s', (source) => {
    expect(labels(layout(source).root).map(({ text }) => text)).toEqual(['(X)']);
    expectStableSave(source, serializeFormulaDoc(mustParse(source)));
  });

  it('does not award a number or extra gap to a row with just a soft-break control', () => {
    const source = latex`\begin{align}a\\[0.5em]\allowbreak\\b\end{align}`;
    const withGap = layout(source);
    expect(labels(withGap.root).map(({ text }) => text)).toEqual(['(1)', '(2)']);
    expect(withGap.height).toBe(layout(source.replace('[0.5em]', '')).height);
    expectStableSave(source);
  });

  it('keeps a starred row unnumbered except for its explicit label and preserves both suppression spellings', () => {
    const source = latex`\begin{align*}a&=b\tag*{X}\notag\nonumber\\c&=d\end{align*}`;
    expect(labels(layout(source).root).map(({ text }) => text)).toEqual(['X']);
    expectStableSave(source);
    expect(labels(layout(latex`\begin{equation}x\notag\end{equation}`).root)).toHaveLength(0);
    expect(labels(layout(latex`\begin{equation*}\begin{aligned}a&=b\\c&=d\end{aligned}\end{equation*}`).root)).toHaveLength(0);
  });

  it('restarts equation numbering in each formula and distinguishes tag parentheses from tag* text', () => {
    const source = latex`\begin{equation}x\end{equation}`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(labels(layout(source).root).map(({ text }) => text)).toEqual(['(1)']);
    }
    expect(labels(layout(latex`\tag{ (x) }a`).root).map(({ text }) => text)).toEqual(['( (x) )']);
    expect(labels(layout(latex`\tag*{(x)}a`).root).map(({ text }) => text)).toEqual(['(x)']);
    expectStableSave(latex`\tag{ a  b }x`);
  });

  it('keeps body anchors stable for a longer label and uses the specified body column and row gaps', () => {
    const base = latex`\begin{align*}a&b&c&d\\e&f&g&h\tag{X}\end{align*}`;
    const expanded = base.replace('{X}', '{LongLabel}');
    const natural = layout(base);
    const longer = layout(expanded);
    const letters = (root: Box) =>
      bodyBoxes(root).filter((box) => box.text?.length === 1 && 'abcdefgh'.includes(box.text));
    const body = letters(natural.root);
    expect(body).toHaveLength(8);
    expect(letters(longer.root).map(({ x, y }) => ({ x, y })))
      .toEqual(body.map(({ x, y }) => ({ x, y })));
    expect(body[1].x - (body[0].x + body[0].width)).toBeCloseTo(0);
    expect(body[2].x - (body[1].x + body[1].width)).toBeCloseTo(32);
    expect(body[4].y - (body[0].y + body[0].height)).toBeCloseTo(8);
    expect(longer.width).toBeGreaterThan(natural.width);

    const extraGap = layout(latex`\begin{align*}a&b&c&d\\[0.5em]e&f&g&h\tag{X}\end{align*}`);
    expect(extraGap.height - natural.height).toBeCloseTo(16);
    const packed = layout(latex`\begin{alignat*}{2}a&b&c&d\end{alignat*}`);
    const packedBody = letters(packed.root);
    expect(packedBody).toHaveLength(4);
    expect(packedBody[2].x - (packedBody[1].x + packedBody[1].width)).toBeCloseTo(0);
  });

  it('R08 keeps geometry finite across extreme row gaps and preserves the original dimensions on reopen', () => {
    const gap = '1' + '0'.repeat(307) + 'em';
    const source = latex`\begin{align}a&=b\\[${gap}]c&=d\\[${gap}]e&=f\\[${gap}]\end{align}`;
    const measured = layout(source);
    for (const box of boxes(measured.root)) {
      expect([box.x, box.y, box.width, box.height].every(Number.isFinite)).toBe(true);
    }
    const withoutTail = source.replace(latex`\\[${gap}]\end`, latex`\end`);
    expect(measured.height).toBe(layout(withoutTail).height);
    const withoutGaps = source.replaceAll(`[${gap}]`, '');
    expect(measured.height - layout(withoutGaps).height).toBe(1_048_576);
    expectStableSave(source);
  });

  it('R09 spends the drawing allowance in row order', () => {
    const source = latex`\begin{align}a\\[20000em]b\\[20000em]c\end{align}`;
    const rows = boxes(layout(source).root).filter(({ text }) => text === 'a' || text === 'b' || text === 'c');
    expect(rows.map(({ text }) => text)).toEqual(['a', 'b', 'c']);
    expect(rows[1].y - rows[0].y).toBe(32 + 8 + 640_000);
    expect(rows[2].y - rows[1].y).toBe(32 + 8 + 408_576);
  });

  it('R10 ignores an extreme tail dimension and preserves the ordinary line gap', () => {
    const gap = '1' + '0'.repeat(307) + 'em';
    const source = latex`\begin{align}a\\[0.5em]b\\[${gap}]\end{align}`;
    const withoutTail = latex`\begin{align}a\\[0.5em]b\end{align}`;
    const baseline = latex`\begin{align}a\\b\end{align}`;
    expect(layout(source).height).toBe(layout(withoutTail).height);
    expect(layout(source).height - layout(baseline).height).toBe(16);
    expectStableSave(source);
  });

  it('R11 does not spend the drawing allowance on boundaries beside an empty row', () => {
    const gap = '1' + '0'.repeat(307) + 'em';
    const source = latex`\begin{align*}a\\[0.5em]b\\[${gap}]\\[${gap}]c\\[0.5em]d\end{align*}`;
    const baseline = source.replaceAll(`[${gap}]`, '').replaceAll('[0.5em]', '');
    expect(layout(source).height - layout(baseline).height).toBe(32);

    const editor = createKernelSession();
    expect(editor.loadLatex(source)).toEqual({ ok: true });
    const node = editor.getDoc().root.children[0];
    if (node.type !== 'multiline') throw new Error('expected align*');
    editor.setCaret(node.rows[2][0].id, 0);
    expect(editor.insertText('x')).toBe(true);
    const filled = source.replace(latex`[${gap}]\\[${gap}]`, latex`[${gap}]x\\[${gap}]`);
    expect(editor.save()).toEqual({ ok: true, latex: filled });
    expectStableSave(filled);
    const filledBaseline = filled.replaceAll(`[${gap}]`, '').replaceAll('[0.5em]', '');
    expect(layout(filled).height - layout(filledBaseline).height).toBe(1_048_576);
  });

  it.each([
    ['R01', 'align', '', ['(1)']],
    ['R02', 'align*', '', []],
    ['R03', 'alignat', '{1}', ['(1)']],
    ['R04', 'alignat*', '{1}', []],
  ] as const)('%s preserves source-only trailing line breaks including optional space', (_id, env, pairs, numbers) => {
    const unbroken = latex`\begin{${env}}${pairs}a&=b\end{${env}}`;
    const withoutTail = layout(unbroken);
    for (const tail of [latex`\\`, latex`\\[0.5em]`]) {
      const source = latex`\begin{${env}}${pairs}a&=b${tail}\end{${env}}`;
      expect(multiline(source).rows).toHaveLength(1);
      const measured = layout(source);
      expect(measured.height).toBeCloseTo(withoutTail.height);
      expect(measured.width).toBeCloseTo(withoutTail.width);
      expect(labels(measured.root).map(({ text }) => text)).toEqual(numbers);
      expect(boxes(measured.root).filter((box) => box.kind === 'placeholder')).toHaveLength(0);
      expectStableSave(source);
    }
  });

  it.each([
    ['alignat', '{2}', '', ['(1)', '(2)']],
    ['alignat*', '{0002}', String.raw`\tag*{X}`, ['X']],
  ] as const)('fills existing trailing columns in a short %s row', (env, pairs, tag, numbers) => {
    const opening = latex`\begin{${env}}${pairs}a&=b&c&=d${tag}\\e&=f`;
    const close = latex`\end{${env}}`;
    const editor = createKernelSession();
    expect(editor.loadLatex(opening + close)).toEqual({ ok: true });
    const block = editor.getDoc().root.children[0];
    if (block.type !== 'multiline') throw new Error('expected an alignment');
    const [top, bottom] = block.rows;
    const topPositions = () => {
      const measured = layoutFormula(editor.getDoc(), metrics, { fontSize: FONT_SIZE });
      return top.map(({ id }) => boxes(measured.root).find((box) => box.nodeId === id)?.x);
    };
    const anchors = topPositions();
    const insertColumn = () => editor.insertStructure({ type: 'multilineEdit', action: 'insertColumn' });
    editor.setCaret(bottom[1].id, bottom[1].children.length);
    const initialSelection = editor.getSelection();
    expect(insertColumn()).toBe(true);
    const third = editor.getSelection().rowId;
    expect(third).not.toBe(bottom[1].id);
    expect(editor.save()).toEqual({ ok: true, latex: opening + '&' + close });
    expect(topPositions()).toEqual(anchors);
    expect(editor.undo()).toBe(true);
    expect(editor.getSelection()).toEqual(initialSelection);
    expect(editor.redo()).toBe(true);
    expect(editor.getSelection()).toEqual({ rowId: third, offset: 0 });
    expect(editor.insertText('g')).toBe(true);
    expect(insertColumn()).toBe(true);
    const fourth = editor.getSelection().rowId;
    expect(topPositions()).toEqual(anchors);
    expect(editor.insertText('h')).toBe(true);
    expect(topPositions()).toEqual(anchors);
    editor.moveCaretUp();
    expect(editor.getSelection().rowId).toBe(top[3].id);
    editor.moveCaretDown();
    expect(editor.getSelection().rowId).toBe(fourth);
    const before = editor.getDoc();
    const caret = editor.getSelection();
    expect(insertColumn()).toBe(false);
    expect(editor.getDoc()).toBe(before);
    expect(editor.getSelection()).toEqual(caret);
    const saved = opening + '&g&h' + close;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expect(labels(layout(saved).root).map(({ text }) => text)).toEqual(numbers);
    expectStableSave(saved);
  });

  it.each(['alignat', 'alignat*'])('R05 %s retains leading zeroes and reports the first excess column', (env) => {
    const source = latex`\begin{${env}}{0002}a&b&c&d\end{${env}}`;
    expect(multiline(source).rows[0]).toHaveLength(4);
    expectStableSave(source);
    const excess = latex`\begin{${env}}{0002}a&b&c&d&e\end{${env}}`;
    expect(mustFail(excess)).toEqual({ type: 'invalid-character', position: excess.lastIndexOf('&') });
  });

  it.each([
    ['alignat', '9007199254740991'],
    ['alignat*', '4294967296'],
    ['alignat*', '00000000000000000000000000000000001'],
  ])('R06 %s uses one real cell even with declared pair count %s', (env, pairs) => {
    const source = latex`\begin{${env}}{${pairs}}x\end{${env}}`;
    const equivalent = latex`\begin{${env}}{1}x\end{${env}}`;
    expect(multiline(source).rows.map((row) => row.length)).toEqual([1]);
    const measured = layout(source);
    const reference = layout(equivalent);
    expect(measured.width).toBeCloseTo(reference.width);
    expect(measured.height).toBeCloseTo(reference.height);
    expect(boxes(measured.root).map(({ kind }) => kind)).toEqual(boxes(reference.root).map(({ kind }) => kind));
    expectStableSave(source);
  });

  it.each([
    '9007199254740992', '999999999999999999999999999999999999', '000', '1 2', '1.0', '1e0',
  ])('R07 refuses invalid alignat pair count %s and reports the start of its argument', (pairs) => {
    const source = latex`\begin{alignat*}{${pairs}}x\end{alignat*}`;
    expect(mustFail(source)).toEqual({ type: 'invalid-character', position: source.indexOf('}{') + 2 });
  });

  it('keeps the legacy alignedat normalization and supports nested baseline cell structures', () => {
    expectStableSave(
      latex`\begin{alignedat}{0002}a&b&c&d\end{alignedat}`,
      latex`\begin{alignedat}{2}a&b&c&d\end{alignedat}`,
    );
    const source = latex`\begin{align}a&=\begin{matrix}x&y\\z&w\end{matrix}\\b&=\left.x\middle|y\right)+\def\f{\R}\f+\minuso\end{align}`;
    expect(multiline(source).rows.map((row) => row.length)).toEqual([2, 2]);
    expect(labels(layout(source).root).map(({ text }) => text)).toEqual(['(1)', '(2)']);
  });

  it('keeps root newline equivalent to a legacy hard line break without rewriting its spelling', () => {
    const legacy = layout(latex`a\\b`);
    const newline = layout(latex`a\newline b`);
    expect(newline.lines).toEqual(legacy.lines);
    expect(newline.height).toBeCloseTo(legacy.height);
    expect(newline.width).toBeCloseTo(legacy.width);
    expectStableSave(latex`a\newline b`);
  });

  it('copies root hard breaks across lines and restores the single-line source on undo', () => {
    for (const separator of [latex`\\`, latex`\newline `]) {
      const editor = createKernelSession();
      expect(editor.loadLatex('a')).toEqual({ ok: true });
      expect(editor.pasteLatex(separator + 'b')).toEqual({ ok: true });
      editor.selectAll();
      expect(editor.copySelection()).toEqual({ ok: true, latex: 'a' + separator + 'b' });
      expect(editor.undo()).toBe(true);
      expect(editor.save()).toEqual({ ok: true, latex: 'a' });
    }
  });

  it('copies cell content without its row label and rejects pasted root breaks in the body', () => {
    const editor = createKernelSession();
    const source = latex`\begin{equation}x\tag{T}\end{equation}`;
    expect(editor.loadLatex(source)).toEqual({ ok: true });
    const node = editor.getDoc().root.children[0];
    if (node.type !== 'multiline') throw new Error('expected equation');
    const cell = node.rows[0][0];
    editor.setRange({ rowId: cell.id, offset: 0 }, { rowId: cell.id, offset: cell.children.length });
    expect(editor.copySelection()).toEqual({ ok: true, latex: 'x' });
    editor.setCaret(cell.id, 0);
    const before = editor.getSelection();
    expect(editor.pasteLatex(latex`a\newline b`).ok).toBe(false);
    expect(editor.getSelection()).toEqual(before);
    expect(editor.save()).toEqual({ ok: true, latex: source });

    const unlabelled = latex`\begin{equation}x\end{equation}`;
    expect(editor.loadLatex(unlabelled)).toEqual({ ok: true });
    editor.moveCaretLeft();
    expect(editor.pasteLatex(latex`a\\b`).ok).toBe(false);
    expect(editor.save()).toEqual({ ok: true, latex: unlabelled });
  });

  it.each(['insertText', 'pasteLatex'] as const)('uses the replacement row for %s across a label boundary', (action) => {
    const source = latex`x\tag*{AB}`;
    for (const reverse of [false, true]) {
      const editor = createKernelSession();
      expect(editor.loadLatex(source)).toEqual({ ok: true });
      const { root } = editor.getDoc();
      const tag = root.children[1];
      if (tag.type !== 'formulaTag') throw new Error('expected tag');
      const body = { rowId: root.id, offset: 1 };
      const label = { rowId: tag.content.id, offset: 1 };
      editor.setRange(reverse ? label : body, reverse ? body : label);
      const selection = editor.getSelection();

      const rejected = editor[action]('中');
      expect(typeof rejected === 'boolean' ? rejected : rejected.ok).toBe(false);
      expect(editor.getSelection()).toEqual(selection);
      expect(editor.canUndo()).toBe(false);
      expect(editor.save()).toEqual({ ok: true, latex: source });

      const accepted = editor[action]('y');
      expect(typeof accepted === 'boolean' ? accepted : accepted.ok).toBe(true);
      expect(editor.save()).toEqual({ ok: true, latex: 'xy' });
      expectStableSave('xy');
      expect(editor.undo()).toBe(true);
      expect(editor.getSelection()).toEqual(selection);
      expect(editor.save()).toEqual({ ok: true, latex: source });

      editor.setRange({ rowId: tag.content.id, offset: 0 }, label);
      const inLabel = editor[action]('中');
      expect(typeof inLabel === 'boolean' ? inLabel : inLabel.ok).toBe(true);
      const edited = latex`x\tag*{中B}`;
      expect(editor.save()).toEqual({ ok: true, latex: edited });
      expectStableSave(edited);
    }
  });

  it.each([
    ['align', '', 'c'],
    ['align', '', '0em'],
    ['align*', '', 'c'],
    ['alignat', '{0002}', 'c'],
    ['alignat*', '{2}', '0em'],
  ])('preserves the first bracket on a continued %s row (%s, %s)', (env, arg, body) => {
    const editor = createKernelSession();
    const opening = latex`\begin{${env}}${arg}a\\`;
    const closing = latex`\end{${env}}`;
    expect(editor.loadLatex(opening + 'b' + closing)).toEqual({ ok: true });
    const block = editor.getDoc().root.children[0];
    if (block.type !== 'multiline') throw new Error('expected an alignment');
    editor.setCaret(block.rows[1][0].id, 0);
    expect(editor.insertStructure({ type: 'delimiters', open: '[' })).toBe(true);
    expect(editor.insertText(body)).toBe(true);
    expect(editor.closeDelimiter(']')).toBe(true);

    const saved = opening + '{}[' + body + ']b' + closing;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expect(editor.loadLatex(saved)).toEqual({ ok: true });
    const reopened = editor.getDoc().root.children[0];
    if (reopened.type !== 'multiline') throw new Error('expected an alignment');
    expect(reopened.rowGaps).toBeUndefined();
    expect(reopened.rows[1][0].children.map((child) => child.type)).toEqual(['delimiters', 'symbol']);
    expect(editor.save()).toEqual({ ok: true, latex: saved });
  });

  it('keeps real spacing, other columns and old multiline syntax distinct from a leading bracket', () => {
    const sized = latex`\begin{align}a\\ [1em][c]&b\end{align}`;
    expect(serializeFormulaDoc(mustParse(sized))).toBe(latex`\begin{align}a\\[1em][c]&b\end{align}`);
    const parsed = mustParse(sized).root.children[0];
    if (parsed.type !== 'multiline') throw new Error('expected an alignment');
    expect(parsed.rowGaps).toEqual(['1em']);
    expect(parsed.rows[1][0].children[0].type).toBe('delimiters');

    expectStableSave(latex`\begin{align}a\\&[c]\end{align}`);
    expectStableSave(latex`\begin{aligned}a\\[c]\end{aligned}`);
    expect(mustFail(latex`\begin{align}a\\ [c]b\end{align}`).type).toBe('invalid-character');
  });

  it('preserves brackets edited into a new root newline without changing legacy root breaks', () => {
    const editor = createKernelSession();
    expect(editor.loadLatex(latex`a\newline b`)).toEqual({ ok: true });
    editor.setCaret(editor.getDoc().root.id, 2);
    expect(editor.insertStructure({ type: 'delimiters', open: '[' })).toBe(true);
    expect(editor.insertText('c')).toBe(true);
    expect(editor.closeDelimiter(']')).toBe(true);
    const saved = latex`a\newline{}[c]b`;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expectStableSave(saved);
    expect(mustParse(saved).root.children.map((node) => node.type)).toEqual([
      'symbol', 'cr', 'delimiters', 'symbol',
    ]);
    expect(mustFail(latex`a\\[c]b`).type).toBe('invalid-character');
  });

  it('keeps explicit groups before a row-leading bracket on repeated saves', () => {
    for (const source of [latex`\begin{align}a\\{}{}[c]\end{align}`, latex`a\newline{}{}[c]`]) {
      const editor = createKernelSession();
      expect(editor.loadLatex(source)).toEqual({ ok: true });
      const { children } = editor.getDoc().root;
      const nodes = children[0].type === 'multiline' ? children[0].rows[1][0].children : children.slice(2);
      expect(nodes.map((node) => node.type)).toEqual(['group', 'group', 'delimiters']);
      expect(serializeFormulaDoc(editor.getDoc())).toBe(source);
      expect(serializeFormulaDoc(mustParse(serializeFormulaDoc(editor.getDoc())))).toBe(source);
    }
  });

  it('copies and removes the same cross-cell content while preserving alignment and line numbers', () => {
    const editor = createKernelSession();
    const source = latex`\begin{align}xa\notag&by\\c&d\tag{Q}\end{align}`;
    expect(editor.loadLatex(source)).toEqual({ ok: true });
    const block = editor.getDoc().root.children[0];
    if (block.type !== 'multiline') throw new Error('expected an alignment');
    const [[left, right]] = block.rows;
    const start = { rowId: left.id, offset: 1 };
    const end = { rowId: right.id, offset: 1 };
    editor.setRange(end, start);
    expect(editor.copySelection()).toEqual({ ok: true, latex: 'ab' });
    editor.moveCaretRight();
    expect(editor.getSelection()).toEqual(end);
    editor.setRange(end, start);
    editor.moveCaretLeft();
    expect(editor.getSelection()).toEqual(start);

    editor.setRange(end, start);
    expect(editor.deleteBackward()).toBe(true);
    const saved = latex`\begin{align}x\notag&y\\c&d\tag{Q}\end{align}`;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expectStableSave(saved);
    expect(editor.undo()).toBe(true);
    expect(editor.getSelection()).toEqual({ ...start, anchor: end });
    expect(editor.save()).toEqual({ ok: true, latex: source });
    editor.selectAll();
    expect(editor.copySelection()).toEqual({ ok: true, latex: source });
  });

  it('rejects a cross-row replacement that would leave another physical row without content', () => {
    const editor = createKernelSession();
    const source = latex`\begin{align*}a&b\\c&d\end{align*}`;
    expect(editor.loadLatex(source)).toEqual({ ok: true });
    const block = editor.getDoc().root.children[0];
    if (block.type !== 'multiline') throw new Error('expected an alignment');
    const start = { rowId: block.rows[0][1].id, offset: 0 };
    const end = { rowId: block.rows[1][1].id, offset: 1 };
    editor.setRange(start, end);
    expect(editor.pasteLatex('z').ok).toBe(false);
    expect(editor.getSelection()).toEqual({ ...end, anchor: start });
    expect(editor.canUndo()).toBe(false);
    expect(editor.save()).toEqual({ ok: true, latex: source });

    editor.setRange(start, { ...end, offset: 0 });
    expect(editor.pasteLatex('z')).toEqual({ ok: true });
    const saved = latex`\begin{align*}a&z\\&d\end{align*}`;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expectStableSave(saved);
  });

  it('preserves literal text pasted into a label and rejects characters outside the label text set', () => {
    const editor = createKernelSession();
    expect(editor.loadLatex(latex`x\tag*{AB}`)).toEqual({ ok: true });
    editor.moveCaretLeft();
    expect(editor.pasteLatex('  中!')).toEqual({ ok: true });
    expect(editor.pasteLatex(latex`\alpha`)).toEqual({ ok: true });
    const saved = latex`x\tag*{AB  中!\textbackslash{}alpha}`;
    expect(editor.save()).toEqual({ ok: true, latex: saved });
    expectStableSave(saved);
    const before = editor.getSelection();
    expect(editor.pasteLatex('🚀').ok).toBe(false);
    expect(editor.getSelection()).toEqual(before);
    expect(editor.save()).toEqual({ ok: true, latex: saved });
  });

  it.each([
    [latex`\begin{align}x`, 'unclosed-environment', null],
    [latex`\begin{align}x\end{align*}`, 'mismatched-environment', latex`\end`],
    [latex`a&b`, 'invalid-character', '&'],
    [latex`\begin{equation}a&b\end{equation}`, 'invalid-character', '&'],
    [latex`\begin{equation}a\\b\end{equation}`, 'invalid-character', latex`\\`],
    [latex`\begin{equation}a\newline b\end{equation}`, 'invalid-character', latex`\newline`],
    [latex`\begin{align}a\\[-1em]b\end{align}`, 'invalid-character', '-1em'],
    [latex`\frac{a\tag{X}}{b}`, 'invalid-character', latex`\tag`],
    [latex`a\notag`, 'invalid-character', latex`\notag`],
    [latex`\begin{align}a\tag{X}&=b\tag*{Y}\end{align}`, 'invalid-character', latex`\tag*`],
    [latex`a\newline b\tag{X}`, 'invalid-character', latex`\tag`],
    [latex`x\tag{X`, 'unclosed-group', null],
    [latex`x\tag{}`, 'invalid-character', '}'],
    [latex`x\tag{  }`, 'invalid-character', '  '],
    [latex`\def\f{y}\begin{equation}\f&b\end{equation}`, 'invalid-character', '&'],
  ] as const)('reports source-relative diagnostics and keeps the active document atomic for %s', (source, type, marker) => {
    const position = marker === null ? source.length : source.indexOf(marker);
    expect(mustFail(source)).toEqual({ type, position });
    const editor = createKernelSession();
    expect(editor.loadLatex('a')).toEqual({ ok: true });
    expect(editor.insertText('b')).toBe(true);
    const previousDoc = editor.getDoc();
    const previousSelection = editor.getSelection();
    expect(editor.loadLatex(source).ok).toBe(false);
    expect(editor.getDoc()).toBe(previousDoc);
    expect(editor.getSelection()).toEqual(previousSelection);
    expect(editor.undo()).toBe(true);
    expect(editor.save()).toEqual({ ok: true, latex: 'a' });
  });

  it.each([
    latex`\frac{\begin{align}a&b\end{align}}{x}`,
    latex`\begin{align}\begin{equation}x\end{equation}\end{align}`,
    latex`\begin{equation}x\end{equation}\begin{align}y\end{align}`,
  ])('rejects an unsupported environment location in %s', (source) => {
    expect(mustFail(source).position).toBe(source.lastIndexOf(latex`\begin`));
  });
});
