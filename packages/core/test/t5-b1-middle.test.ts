import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { getDelimiter } from '../src/kernel/delimiters';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc, FormulaNode, FormulaRow } from '../src/index';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * T5-B1（`\middle`，左/中/右定界符）。KaTeX v0.19.1 oracle 见派单 §7.1：
 * - `\middle` 只在未闭合 `\left` 内合法（裸用 = `unexpected-close`）；
 * - 组 body 内：中缀与左右定界符同高拉伸、两侧各 0.05em（MathML `lspace/rspace`）；
 * - `\middle.` 为空定界符（无字形、不拉伸、无间距）；
 * - `\middle` 在 `\frac`/矩阵实参/花括号组内合法，按派单 §7.4 裁定取自然字号、
 *   不跟随外层组拉伸；KaTeX 内层竖线为 size 1（≈1.2em）与项目自然字号（1em）
 *   的差异登记在派单，不在此断言间距（旧「上下文间距 0em」由退化样例推出，已撤回）。
 */

const cp = (codePoint: number): string => String.fromCodePoint(codePoint);

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + source + ' ' + JSON.stringify(result.diagnostics));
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

/** 保存 → 重开（解析 → 序列化 → 再解析 → 再序列化），返回两次序列化结果。 */
function roundTrip(source: string): { first: string; second: string; reopened: FormulaDoc } {
  const first = serializeFormulaDoc(mustParse(source));
  const reopened = mustParse(first);
  return { first, second: serializeFormulaDoc(reopened), reopened };
}

/** 结构形状（剥掉随机 id），用于重开后的结构对比。 */
function shape(node: FormulaNode): unknown {
  switch (node.type) {
    case 'middle':
      return { type: 'middle', delimiter: node.delimiter };
    case 'delimiters':
      return { type: 'delimiters', open: node.open, close: node.close, stretchy: node.stretchy, body: shapeRow(node.body) };
    case 'group':
      return { type: 'group', body: shapeRow(node.body) };
    case 'scripts':
      return {
        type: 'scripts',
        base: shapeRow(node.base),
        sub: node.sub ? shapeRow(node.sub) : undefined,
        sup: node.sup ? shapeRow(node.sup) : undefined,
      };
    case 'symbol':
      return { type: 'symbol', value: node.value, literal: node.literal, command: node.command };
    default:
      return { type: node.type };
  }
}

function shapeRow(row: FormulaRow): unknown[] {
  return row.children.map(shape);
}

const metrics = {
  measureText: (text: string, style: { fontSize: number }) => ({
    width: text.length * style.fontSize * 0.5,
    height: style.fontSize,
  }),
};

const FONT_SIZE = 32;

function layoutOf(source: string): FormulaLayoutBox {
  return layoutFormula(mustParse(source), metrics, { fontSize: FONT_SIZE }).root;
}

function findBox(root: FormulaLayoutBox, kind: string): FormulaLayoutBox[] {
  const found: FormulaLayoutBox[] = [];
  const walk = (box: FormulaLayoutBox): void => {
    if (box.kind === kind) {
      found.push(box);
    }
    for (const child of box.children ?? []) {
      walk(child);
    }
  };
  walk(root);
  return found;
}

/** 取 `\left…\right` 组盒（root 第一个子盒）。 */
function groupAt(root: FormulaLayoutBox): FormulaLayoutBox {
  const group = root.children?.[0];
  if (group === undefined || group.kind !== 'delimiters') {
    throw new Error('expected a delimiters group at root');
  }
  return group;
}

/** 取模型里的 `\left…\right` 组节点（root 第一个子节点）。 */
function groupNode(doc: FormulaDoc): Extract<FormulaNode, { type: 'delimiters' }> {
  const group = doc.root.children[0];
  if (group === undefined || group.type !== 'delimiters') {
    throw new Error('expected a delimiters node at root');
  }
  return group;
}

/** 每层都同时含直接 `\middle|` 与内层 `\left…\right` 的深嵌套公式。 */
function nestedMiddle(depth: number): string {
  let inner = 'x';
  for (let level = 0; level < depth; level += 1) {
    inner = '\\left( \\middle| ' + inner + ' \\right)';
  }
  return inner;
}

/** 统计一次布局的度量（measureText）调用次数——用调用量而非墙钟判定复杂度。 */
function measureCount(source: string): number {
  let calls = 0;
  const counting = {
    measureText: (text: string, style: { fontSize: number }) => {
      calls += 1;
      return { width: text.length * style.fontSize * 0.5, height: style.fontSize };
    },
  };
  layoutFormula(mustParse(source), counting, { fontSize: FONT_SIZE });
  return calls;
}

describe('T5-B1 parse / serialize', () => {
  it('accepts \\middle between \\left and \\right and round-trips the spelling', () => {
    for (const source of [
      '\\left( a \\middle| b \\right)',
      '\\left\\{ x \\middle\\Vert y \\right\\}',
      '\\left. a \\middle/ b \\right.',
      '\\left( a \\middle. b \\right)',
    ]) {
      const { first, second } = roundTrip(source);
      expect(second).toBe(first);
      expect(first).not.toBe('');
    }
  });

  it('attributes \\middle to the nearest open \\left (nested groups)', () => {
    const source = '\\left( \\left[ a \\middle| b \\right] \\middle/ c \\right)';
    const outer = groupNode(mustParse(source));
    expect(outer.body.children.map((node) => node.type)).toEqual(['delimiters', 'middle', 'symbol']);
    const inner = outer.body.children[0];
    if (inner.type !== 'delimiters') {
      throw new Error('expected inner delimiters');
    }
    expect(inner.body.children.map((node) => node.type)).toEqual(['symbol', 'middle', 'symbol']);
    expect((inner.body.children[1] as { delimiter: string }).delimiter).toBe('|');
    expect((outer.body.children[1] as { delimiter: string }).delimiter).toBe('/');

    const { first, second } = roundTrip(source);
    expect(second).toBe(first);
  });

  it('keeps \\middle inside a braced group but owned by the outer \\left', () => {
    const outer = groupNode(mustParse('\\left( a{b\\middle|c}d \\right)'));
    expect(outer.body.children.map((node) => node.type)).toEqual(['symbol', 'group', 'symbol']);
    const group = outer.body.children[1];
    if (group.type !== 'group') {
      throw new Error('expected group');
    }
    expect(group.body.children.map((node) => node.type)).toEqual(['symbol', 'middle', 'symbol']);
    expect(roundTrip('\\left( a{b\\middle|c}d \\right)').first).toBe('\\left(a{b\\middle|c}d\\right)');
  });

  it('round-trips a letter control-word delimiter without gluing the next atom', () => {
    // 尾段是控制字（\middle\vert）时复用 serializeRow 的分隔空格规则：
    // 缺空格会被重开解析成 \vertb（未知命令）。
    const { first, second, reopened } = roundTrip('\\left(a\\middle\\vert b\\right)');
    expect(first).toBe('\\left(a\\middle\\vert b\\right)');
    expect(second).toBe(first);
    expect(shapeRow(groupNode(reopened).body)).toEqual([
      { type: 'symbol', value: 'a', literal: undefined, command: undefined },
      { type: 'middle', delimiter: '\\vert' },
      { type: 'symbol', value: 'b', literal: undefined, command: undefined },
    ]);
  });

  it('keeps \\middle in \\frac arguments and matrix cells (KaTeX: legal)', () => {
    expect(mustParse('\\left( \\frac{\\middle|}{2} \\right)').root.children[0]).toMatchObject({ type: 'delimiters' });
    expect(mustParse('\\left( \\begin{matrix}\\middle|\\\\1\\end{matrix} \\right)').root.children[0])
      .toMatchObject({ type: 'delimiters' });
    expect(roundTrip('\\left( \\frac{\\middle|}{2} \\right)').second).toBe('\\left(\\frac{\\middle|}{2}\\right)');
  });

  it('allows a script on \\middle (KaTeX: ^ attaches to middle)', () => {
    const { first, second, reopened } = roundTrip('\\left( a \\middle|^2 b \\right)');
    expect(first).toBe('\\left(a\\middle|^{2}b\\right)');
    expect(second).toBe(first);
    const scripts = groupNode(reopened).body.children[1];
    expect(scripts).toMatchObject({ type: 'scripts' });
    if (scripts.type !== 'scripts') {
      throw new Error('expected scripts');
    }
    expect(scripts.base.children.map((node) => node.type)).toEqual(['middle']);
  });

  it('lets \\noexpand\\middle through unchanged', () => {
    expect(serializeFormulaDoc(mustParse('\\left( a \\noexpand\\middle| b \\right)')))
      .toBe('\\left(a\\middle|b\\right)');
  });
});

describe('T5-B1 rejections', () => {
  it('rejects a bare \\middle with unexpected-close at the command start', () => {
    const diagnostic = mustFail('a\\middle| b');
    expect(diagnostic.type).toBe('unexpected-close');
    expect(diagnostic.position).toBe(1);
    expect(diagnostic.message).toContain('without preceding');
  });

  it('rejects \\middle after the closing \\right', () => {
    const diagnostic = mustFail('\\left( a \\right) \\middle| b');
    expect(diagnostic.type).toBe('unexpected-close');
    expect(diagnostic.message).toContain('without preceding');
  });

  it('reports an unclosed \\left group when \\middle has no \\right', () => {
    expect(mustFail('\\left( a \\middle|').type).toBe('unclosed-group');
  });

  it('rejects a non-sizeable delimiter argument after \\middle', () => {
    const diagnostic = mustFail('\\left( a \\middle\\lBrace b \\right)');
    expect(diagnostic.type).toBe('invalid-character');
    expect(diagnostic.message).toContain('expected a delimiter after \\middle');
  });

  it('does not leak depth when \\left has a bad delimiter argument', () => {
    // `\left` 缺参（`\middle` 不是定界符）→ invalid-character；若深度泄漏，
    // 后面的 `\middle|` 会被误当合法中缀。
    expect(mustFail('\\left \\middle|').type).toBe('invalid-character');
    expect(mustFail('\\middle|').type).toBe('unexpected-close');
  });
});

describe('T5-B1 layout', () => {
  it('stretches the middle glyph with the group (>= content height)', () => {
    const root = layoutOf('\\left| x \\middle| \\frac{a}{b} \\right|');
    const middle = findBox(root, 'middle');
    expect(middle).toHaveLength(1);
    const frac = findBox(root, 'frac');
    expect(frac).toHaveLength(1);
    expect(middle[0].height).toBeGreaterThanOrEqual(frac[0].height);
    // 中缀与左右同高：三者字号一致（字形按目标高度同比放大）。
    const open = groupAt(root).marks!.find((mark) => mark.role === 'delimiter-open')!;
    const close = groupAt(root).marks!.find((mark) => mark.role === 'delimiter-close')!;
    expect(middle[0].fontSize).toBeCloseTo(open.glyphFontSize!, 6);
    expect(middle[0].fontSize).toBeCloseTo(close.glyphFontSize!, 6);
    expect(middle[0].height).toBeCloseTo(open.glyphFontSize!, 6);
  });

  it('centers the middle on the group midline like the delimiters', () => {
    const root = layoutOf('\\left| x \\middle| \\frac{a}{b} \\right|');
    const group = groupAt(root);
    const body = group.children![0];
    const middle = findBox(root, 'middle')[0];
    const open = group.marks!.find((mark) => mark.role === 'delimiter-open')!;
    const middleCenter = group.y + body.y + middle.y + middle.height / 2;
    expect(middleCenter).toBeCloseTo(open.glyphY!, 6);
    expect(group.height).toBeGreaterThanOrEqual(middle.height);
  });

  it('stretches a legacy paren group containing \\middle', () => {
    // `\left( … \right)` 走存量括号路径（SVG 路径绘制），仍须按中缀拉伸（派单 §7 第 2 点）。
    const root = layoutOf('\\left( x \\middle| y \\right)');
    const group = groupAt(root);
    const middle = findBox(root, 'middle')[0];
    expect(middle.height).toBeGreaterThan(FONT_SIZE);
    expect(middle.height).toBeCloseTo(group.height, 6);
  });

  it('gives \\middle. no width, no glyph and no 0.05em gap', () => {
    const root = layoutOf('\\left( a \\middle. b \\right)');
    const middle = findBox(root, 'middle')[0];
    expect(middle.width).toBe(0);
    expect(middle.height).toBe(0);
    expect(middle.text).toBeUndefined();
    // 无字形的 `\middle.` 不叠加 0.05em：与 `ab` 同宽。
    const plain = layoutOf('\\left( ab \\right)');
    expect(groupAt(root).children![0].width).toBeCloseTo(groupAt(plain).children![0].width, 6);
  });

  it('adds 0.05em on both sides of a visible \\middle', () => {
    const plain = groupAt(layoutOf('\\left( ab \\right)')).children![0];
    const spacedRoot = layoutOf('\\left( a \\middle| b \\right)');
    const spaced = groupAt(spacedRoot).children![0];
    const middle = findBox(spacedRoot, 'middle')[0];
    expect(spaced.width).toBeCloseTo(plain.width + middle.width + FONT_SIZE * 0.1, 6);
  });

  it('adds 0.05em on both sides of a scripted \\middle (superscript)', () => {
    // qa 实测缺陷：`scripts` 包住中缀后行缝邻居是 scripts 而不是 middle，
    // 两侧 0.05em 曾整体丢失（32 px 下两侧皆 0）。与 `\middle.` 版本比宽差，
    // 差额须恰为中缀字形宽 + 两侧各 0.05em。
    const spaced = groupAt(layoutOf('\\left( a \\middle|^{2} b \\right)'));
    const empty = groupAt(layoutOf('\\left( a \\middle.^{2} b \\right)'));
    const middle = findBox(spaced, 'middle')[0];
    expect(spaced.width - empty.width).toBeCloseTo(middle.width + FONT_SIZE * 0.1, 6);
  });

  it('adds 0.05em on both sides of a scripted \\middle (subscript)', () => {
    const spaced = groupAt(layoutOf('\\left( a \\middle|_2 b \\right)'));
    const empty = groupAt(layoutOf('\\left( a \\middle._2 b \\right)'));
    const middle = findBox(spaced, 'middle')[0];
    expect(spaced.width - empty.width).toBeCloseTo(middle.width + FONT_SIZE * 0.1, 6);
  });

  it('yields the scripted \\middle gap to an explicit spacing atom', () => {
    // 左侧显式 `\,` 在场：自动间距让位，只保留右侧 0.05em（不叠加）。
    const spaced = groupAt(layoutOf('\\left( a\\, \\middle|^{2} b \\right)'));
    const empty = groupAt(layoutOf('\\left( a\\, \\middle.^{2} b \\right)'));
    const middle = findBox(spaced, 'middle')[0];
    expect(spaced.width - empty.width).toBeCloseTo(middle.width + FONT_SIZE * 0.05, 6);
  });

  it('adds no 0.05em to a scripted \\middle inside \\frac (boundary)', () => {
    const inside = layoutOf('\\left( \\frac{a\\middle|^{2}b}{c} \\right)');
    const empty = layoutOf('\\left( \\frac{a\\middle.^{2}b}{c} \\right)');
    const middle = findBox(inside, 'middle')[0];
    expect(groupAt(inside).width - groupAt(empty).width).toBeCloseTo(middle.width, 6);
  });

  it('keeps \\middle at natural height inside \\frac and matrix (boundary)', () => {
    const cases = [
      '\\left( \\middle| \\frac{\\middle|}{\\frac{a}{b}} \\right)',
      '\\left( \\middle| \\begin{matrix}\\middle|\\\\\\frac{a}{b}\\end{matrix} \\right)',
    ];
    for (const source of cases) {
      const middles = findBox(layoutOf(source), 'middle');
      expect(middles).toHaveLength(2);
      // [0] = 组内直接中缀（拉伸）；[1] = 边界内的中缀（自然高度）。
      expect(middles[0].fontSize!).toBeGreaterThan(FONT_SIZE);
      expect(middles[1].fontSize).toBe(FONT_SIZE);
      expect(middles[1].height).toBeCloseTo(FONT_SIZE, 6);
    }
  });

  it('stretches \\middle inside a braced group of the same \\left', () => {
    const root = layoutOf('\\left( \\frac{a}{b}{\\middle|} \\right)');
    expect(findBox(root, 'middle')[0].fontSize!).toBeGreaterThan(FONT_SIZE);
  });

  it('stretches \\middle used as a script base', () => {
    const root = layoutOf('\\left( \\frac{a}{b} \\middle|^{2} \\right)');
    expect(findBox(root, 'middle')[0].fontSize!).toBeGreaterThan(FONT_SIZE);
  });

  it('attributes a nested \\middle to the inner group only', () => {
    const root = layoutOf('\\left( \\left[ a \\middle| b \\right] c \\right)');
    const inner = findBox(root, 'delimiters')[1];
    const middle = findBox(root, 'middle')[0];
    // 内层组目标高度 = 32 + 0.2em = 38.4；外层不含中缀 → 高度 = 38.4 + 0.2em = 44.8。
    expect(middle.height).toBeCloseTo(38.4, 6);
    expect(inner.height).toBeCloseTo(38.4, 6);
    expect(groupAt(root).height).toBeCloseTo(44.8, 6);
  });

  it('keeps the single-pass geometry for \\left…\\right without \\middle', () => {
    // 无中缀路径零改动：组高 = 内容高（84.2）+ 0.2em（6.4）= 90.6；
    // 若误走两遍布局再叠一次 0.2em 会得到 97 附近。
    expect(groupAt(layoutOf('\\left| \\frac{a}{b} \\right|')).height).toBeCloseTo(90.6, 6);
  });

  it('keeps the measurement count bounded on deep nesting (no 2^depth)', () => {
    // 每层同时含直接 `\middle` 与内层 `\left…\right` 时，第二遍若重新进入内层
    // 组，内层会再跑自己的两遍 → 最深层工作量按 2^深度 增长（编辑/导入卡死）。
    // 断言用度量调用次数，不用墙钟阈值。
    const counts = [4, 6, 8].map((depth) => measureCount(nestedMiddle(depth)));
    // 嵌套深度每 +1 只增加常数级调用（线性）；指数增长时 d=8 约为 d=4 的 16 倍。
    expect(counts[2] / counts[0]).toBeLessThan(3);
    expect(counts[1] - counts[0]).toBeLessThan(20);
    expect(counts[2] - counts[1]).toBeLessThan(20);
    // 几何不受优化影响：最外层组仍按内容高度 + 0.2em 拉伸。
    const outer = groupAt(layoutOf(nestedMiddle(4)));
    const middles = findBox(layoutOf(nestedMiddle(4)), 'middle');
    expect(middles).toHaveLength(4);
    expect(outer.height).toBeGreaterThan(FONT_SIZE);
  });

  it('scopes the boundary reuse table to a single layoutFormula call', () => {
    // professor 裁定：边界复用表不得跨 `measureText` 回调重入共享——同一文档
    // 不同字号重入时 nodeId 相同，会取到外层字号的盒。这里在第二遍度量
    // `\middle` 字形（第 2 次见到该字形）时以 16 号字重入布局，断言内层 `\frac`
    // 盒与同字号单独布局逐值相同。
    const doc = mustParse('\\left( x \\middle| \\frac{a}{b} \\right)');
    const expected = findBox(layoutFormula(doc, metrics, { fontSize: 16 }).root, 'frac')[0];
    let middleMeasures = 0;
    let innerFrac: FormulaLayoutBox | undefined;
    const reentrant = {
      measureText: (text: string, style: { fontSize: number }) => {
        if (text === cp(0x2223) && (middleMeasures += 1) === 2) {
          innerFrac = findBox(layoutFormula(doc, metrics, { fontSize: 16 }).root, 'frac')[0];
        }
        return { width: text.length * style.fontSize * 0.5, height: style.fontSize };
      },
    };
    layoutFormula(doc, reentrant, { fontSize: FONT_SIZE });
    expect(innerFrac).toBeDefined();
    expect(innerFrac?.height).toBe(expected.height);
    expect(innerFrac?.width).toBe(expected.width);
  });
});

describe('T5-B1 clipboard: orphaned \\middle survives copy → paste → reopen', () => {
  function firstDelimiters(session: ReturnType<typeof createKernelSession>) {
    const node = session.getDoc().root.children[0];
    if (node.type !== 'delimiters') {
      throw new Error('expected a delimiters node, got ' + node.type);
    }
    return node;
  }

  it('wraps a copied fragment that lost its stretchy delimiter, then pastes and reopens', () => {
    // professor 预审缺陷：片段按根序列化会得到裸 `a\middle|b`，同编辑器粘贴因
    // `parseLatex` 顶层拒绝 `\middle` 而失败。修复后仅在悬空时补空定界符包裹。
    const session = createKernelSession();
    expect(session.loadLatex('\\left( a \\middle| b \\right)')).toMatchObject({ ok: true });
    const bodyId = firstDelimiters(session).body.id;
    session.setRange({ rowId: bodyId, offset: 0 }, { rowId: bodyId, offset: 3 });
    const copied = session.copySelection();
    expect(copied).toMatchObject({ ok: true, latex: '\\left.a\\middle|b\\right.' });
    if (!copied.ok) {
      throw new Error('copy failed');
    }

    // 同一编辑器原位粘贴：修复前裸 `a\middle|b` 在此处被拒。
    expect(session.pasteLatex(copied.latex)).toEqual({ ok: true });
    const saved = session.save();
    expect(saved).toMatchObject({ ok: true });
    if (!saved.ok) {
      throw new Error('save failed');
    }
    expect(saved.latex).toBe('\\left(\\left.a\\middle|b\\right.\\right)');

    // 保存 → 重开逐字一致。
    const reopened = createKernelSession();
    expect(reopened.loadLatex(saved.latex)).toMatchObject({ ok: true });
    expect(reopened.save()).toMatchObject({ ok: true, latex: saved.latex });

    // 另一个编辑器粘贴同一剪贴板文本同样可解析、可保存。
    const other = createKernelSession();
    expect(other.loadLatex('x')).toMatchObject({ ok: true });
    other.selectAll();
    expect(other.pasteLatex(copied.latex)).toEqual({ ok: true });
    expect(other.save()).toMatchObject({ ok: true, latex: '\\left.a\\middle|b\\right.' });
    expect(other.copySelection()).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('wraps an orphaned \\middle in a fraction numerator (ownership crosses boundaries)', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\left( \\frac{a\\middle|b}{c} \\right)')).toMatchObject({ ok: true });
    const fraction = firstDelimiters(session).body.children[0];
    if (fraction.type !== 'frac') {
      throw new Error('expected a fraction, got ' + fraction.type);
    }
    session.setRange({ rowId: fraction.numerator.id, offset: 0 }, { rowId: fraction.numerator.id, offset: 3 });
    expect(session.copySelection()).toMatchObject({ ok: true, latex: '\\left.a\\middle|b\\right.' });
  });

  it('keeps complete delimiter groups and middle-free fragments unwrapped', () => {
    const group = createKernelSession();
    expect(group.loadLatex('\\left( a \\middle| b \\right)')).toMatchObject({ ok: true });
    const rootId = group.getDoc().root.id;
    group.setRange({ rowId: rootId, offset: 0 }, { rowId: rootId, offset: 1 });
    expect(group.copySelection()).toMatchObject({ ok: true, latex: '\\left(a\\middle|b\\right)' });

    const plain = createKernelSession();
    expect(plain.loadLatex('a+bc')).toMatchObject({ ok: true });
    const plainRootId = plain.getDoc().root.id;
    plain.setRange({ rowId: plainRootId, offset: 2 }, { rowId: plainRootId, offset: 3 });
    expect(plain.copySelection()).toMatchObject({ ok: true, latex: 'b' });
  });

  it('keeps the bare-command diagnostic strict for pasted \\middle', () => {
    const session = createKernelSession();
    expect(session.loadLatex('x')).toMatchObject({ ok: true });
    session.selectAll();
    const before = session.getDoc();
    const pasted = session.pasteLatex('a\\middle|b');
    expect(pasted).toMatchObject({ ok: false });
    if (pasted.ok) {
      throw new Error('expected bare \\middle to be rejected');
    }
    expect(pasted.diagnostics[0]).toMatchObject({ type: 'unexpected-close', position: 1 });
    expect(session.getDoc()).toBe(before);
  });
});

describe('T5-B1 delimiter table contract', () => {
  it('renders the delimiter glyph of each visible \\middle argument', () => {
    const parallel = findBox(layoutOf('\\left( a \\middle\\Vert b \\right)'), 'middle')[0];
    expect(parallel.text).toBe(getDelimiter('\\Vert')!.glyph);
    expect(parallel.text).toBe(cp(0x2225));
    const bar = findBox(layoutOf('\\left( a \\middle| b \\right)'), 'middle')[0];
    expect(bar.text).toBe(cp(0x2223));
  });
});
