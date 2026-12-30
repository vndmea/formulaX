import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc, FormulaMatrixEnv, FormulaStructure } from '../src/index';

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

function matrixOf(doc: FormulaDoc) {
  const node = doc.root.children[0];
  if (node?.type !== 'matrix') {
    throw new Error('expected a matrix node at root');
  }
  return node;
}

function operatorOf(doc: FormulaDoc) {
  const node = doc.root.children[0];
  if (node?.type !== 'operator') {
    throw new Error('expected an operator node at root');
  }
  return node;
}

describe('phase 3: parse/serialize — operators, functions, symbols', () => {
  it('roundtrips big operators with limits in both orders', () => {
    expect(serializeFormulaDoc(mustParse('\\int_{1}^{2}'))).toBe('\\int_{1}^{2}');
    expect(serializeFormulaDoc(mustParse('\\int^{2}_{1}'))).toBe('\\int_{1}^{2}');
    expect(serializeFormulaDoc(mustParse('\\sum_{i=1}^{n}'))).toBe('\\sum_{i=1}^{n}');
    expect(serializeFormulaDoc(mustParse('\\lim_{x\\to0}'))).toBe('\\lim_{x\\to0}');
    const lim = operatorOf(mustParse('\\lim_{x\\to0}'));
    expect(lim.command).toBe('lim');
    expect(lim.sub?.children.map((child) => (child.type === 'symbol' ? child.value : child.type))).toEqual(['x', '→', '0']);
    expect(lim.sup).toBeUndefined();
  });

  it('parses a bare operator and saves it', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\sum')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\sum' });
  });

  it('reports an empty limit as incomplete', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\sum_{}^{}')).toEqual({ ok: true });
    expect(session.save().ok).toBe(false);
  });

  it('rejects a superscript on \\lim as duplicate-script', () => {
    expect(mustFail('\\lim^2').type).toBe('duplicate-script');
  });

  it('rejects a third limit after a complete operator (duplicate limit)', () => {
    expect(mustFail('\\int_1^2^3').type).toBe('duplicate-script');
  });

  it('serializes functions with a space before letters only', () => {
    expect(serializeFormulaDoc(mustParse('\\sin x'))).toBe('\\sin x');
    expect(serializeFormulaDoc(mustParse('\\sin 2'))).toBe('\\sin2');
    expect(serializeFormulaDoc(mustParse('\\sin(x)'))).toBe('\\sin(x)');
    expect(serializeFormulaDoc(mustParse('\\log\\sin x'))).toBe('\\log\\sin x');
  });

  it('binds scripts on the function name', () => {
    expect(serializeFormulaDoc(mustParse('\\sin^2'))).toBe('\\sin^{2}');
    expect(serializeFormulaDoc(mustParse('\\log_{10}'))).toBe('\\log_{10}');
  });

  it('preserves command spelling aliases for symbols', () => {
    expect(serializeFormulaDoc(mustParse('\\to'))).toBe('\\to');
    expect(serializeFormulaDoc(mustParse('\\rightarrow'))).toBe('\\rightarrow');
    expect(mustParse('\\to').root.children[0]).toMatchObject({ type: 'symbol', value: '→', command: 'to' });
    expect(serializeFormulaDoc(mustParse('\\alpha_2'))).toBe('\\alpha_{2}');
    // \times 是控制字，后接字母会粘成未知命令 \timesb；序列化补分隔空格（d1 修复）。
    expect(serializeFormulaDoc(mustParse('a\\times b'))).toBe('a\\times b');
  });

  it('accepts < and > as relation characters', () => {
    expect(serializeFormulaDoc(mustParse('a<b>c'))).toBe('a<b>c');
    const session = createKernelSession();
    expect(session.insertText('<')).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('<');
  });

  it('still rejects unsupported commands and stray separators', () => {
    // \varepsilon 进入 S5-A 覆盖表后不再锚定 unsupported；改用表外需信任命令。
    expect(mustFail('\\htmlClass{a}{b}')).toMatchObject({ type: 'unsupported-command', position: 0 });
    expect(mustFail('a&b')).toMatchObject({ type: 'invalid-character', position: 1 });
    // 5-P9 裁定 6（旧断言位移）：顶层 `\\` 现为 cr 换行节点（合法，roundtrip 见
    // multiline.test.ts）；组内（环境外非顶层）`\\` 仍沿用不支持口径。
    expect(mustFail('{a\\\\b}')).toMatchObject({ type: 'unsupported-command', position: 2 });
    expect(mustFail('\\end{matrix}')).toMatchObject({ type: 'unexpected-close', position: 0 });
  });
});

describe('phase 3: matrix environments', () => {
  it('roundtrips a 2x2 matrix and a cases block', () => {
    const matrix = mustParse('\\begin{matrix}a&b\\\\c&d\\end{matrix}');
    const node = matrixOf(matrix);
    expect(node.env).toBe('matrix');
    expect(node.columns).toBe(2);
    expect(node.cells).toHaveLength(4);
    expect(serializeFormulaDoc(matrix)).toBe('\\begin{matrix}a&b\\\\c&d\\end{matrix}');
    expect(serializeFormulaDoc(mustParse('\\begin{cases}a&b\\\\c&d\\end{cases}'))).toBe('\\begin{cases}a&b\\\\c&d\\end{cases}');
    expect(serializeFormulaDoc(mustParse('\\begin{pmatrix}1&2\\end{pmatrix}'))).toBe('\\begin{pmatrix}1&2\\end{pmatrix}');
    expect(serializeFormulaDoc(mustParse('\\begin{bmatrix}1&2\\end{bmatrix}'))).toBe('\\begin{bmatrix}1&2\\end{bmatrix}');
  });

  it('pads ragged rows and keeps empty cells round-trip safe', () => {
    const ragged = mustParse('\\begin{matrix}a\\\\b&c\\end{matrix}');
    const node = matrixOf(ragged);
    expect(node.columns).toBe(2);
    expect(node.cells).toHaveLength(4);
    expect(node.cells[1].children).toHaveLength(0);
    expect(serializeFormulaDoc(ragged)).toBe('\\begin{matrix}a&\\\\b&c\\end{matrix}');
    expect(serializeFormulaDoc(mustParse('\\begin{matrix}a&&b\\end{matrix}'))).toBe('\\begin{matrix}a&&b\\end{matrix}');
  });

  it('treats an empty environment as 1x1 and drops a trailing row break', () => {
    expect(serializeFormulaDoc(mustParse('\\begin{matrix}\\end{matrix}'))).toBe('\\begin{matrix}\\end{matrix}');
    expect(serializeFormulaDoc(mustParse('\\begin{matrix}a&b\\\\\\end{matrix}'))).toBe('\\begin{matrix}a&b\\end{matrix}');
  });

  it('supports nested matrices inside cells', () => {
    const source = '\\begin{matrix}\\begin{matrix}a\\end{matrix}&b\\end{matrix}';
    const node = matrixOf(mustParse(source));
    expect(node.columns).toBe(2);
    expect(node.cells[0].children[0]?.type).toBe('matrix');
    expect(serializeFormulaDoc(mustParse(source))).toBe(source);
  });

  it('reports environment diagnostics at pinned positions', () => {
    expect(mustFail('\\begin{matrix}a')).toMatchObject({ type: 'unclosed-environment', position: 15 });
    expect(mustFail('\\begin{matrix}a\\end{pmatrix}')).toMatchObject({ type: 'mismatched-environment', position: 15 });
    expect(mustFail('\\begin{unsupported}x\\end{unsupported}')).toMatchObject({ type: 'unsupported-command', position: 0 });
  });

  it('saves documents whose matrix cells are empty (cells are not required)', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\begin{matrix}a&\\end{matrix}')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\begin{matrix}a&\\end{matrix}' });
  });

  it('edits inside cells through the session', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\begin{matrix}a&b\\\\c&d\\end{matrix}')).toEqual({ ok: true });
    const node = matrixOf(session.getDoc());
    session.setCaret(node.cells[3].id, 1);
    expect(session.insertText('e')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\begin{matrix}a&b\\\\c&de\\end{matrix}' });
  });
});

describe('phase 3: insertStructure payloads', () => {
  it('inserts operators, functions and table symbols at the caret', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'operator', command: 'int' })).toBe(true);
    const operator = operatorOf(session.getDoc());
    expect(operator.sub?.children).toHaveLength(0);
    expect(operator.sup?.children).toHaveLength(0);
    expect(session.getSelection().rowId).toBe(operator.sub?.id);

    const fresh = createKernelSession();
    expect(fresh.insertStructure({ type: 'function', name: 'sin' })).toBe(true);
    expect(serializeFormulaDoc(fresh.getDoc())).toBe('\\sin');
    expect(fresh.insertStructure({ type: 'symbol', command: 'times' })).toBe(true);
    expect(serializeFormulaDoc(fresh.getDoc())).toBe('\\sin\\times');
  });

  it('inserts a matrix template with the caret in the first cell', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'matrix', rows: 2, columns: 3, env: 'matrix' })).toBe(true);
    const node = matrixOf(session.getDoc());
    expect(node.cells).toHaveLength(6);
    expect(node.columns).toBe(3);
    expect(session.getSelection().rowId).toBe(node.cells[0].id);
    expect(session.insertText('a')).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\begin{matrix}a&&\\\\&&\\end{matrix}');
  });

  it('inserts an array template and synthesizes a centered column spec (5-P8 F1)', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'matrix', rows: 2, columns: 2, env: 'array' })).toBe(true);
    const node = matrixOf(session.getDoc());
    // F1 修复：array 是唯一带必选 {colSpec} 的环境，insert 合成 'c'.repeat(columns)。
    expect(node.colSpec).toBe('cc');
    expect(session.save()).toEqual({ ok: true, latex: '\\begin{array}{cc}&\\\\&\\end{array}' });
    // 此前 insert(array) 得 \begin{array}（无 {spec}），再导入即 invalid-character@13。
    const reparsed = createKernelSession();
    expect(reparsed.loadLatex('\\begin{array}{cc}&\\\\&\\end{array}')).toEqual({ ok: true });
    const reparsedNode = matrixOf(reparsed.getDoc());
    expect(reparsedNode.env).toBe('array');
    expect(reparsedNode.colSpec).toBe('cc');
    expect(reparsedNode.columns).toBe(2);
    expect(reparsedNode.cells).toHaveLength(4);
    expect(reparsed.save()).toEqual({ ok: true, latex: '\\begin{array}{cc}&\\\\&\\end{array}' });
    // 列规格随列数铺开：3 列 → 'ccc'。
    const wide = createKernelSession();
    expect(wide.insertStructure({ type: 'matrix', rows: 1, columns: 3, env: 'array' })).toBe(true);
    expect(matrixOf(wide.getDoc()).colSpec).toBe('ccc');
  });

  it('insert→save→reimport is stable across every matrix environment (5-P8 F1 self-check)', () => {
    const envs: FormulaMatrixEnv[] = [
      'matrix', 'pmatrix', 'bmatrix', 'cases',
      'Bmatrix', 'vmatrix', 'Vmatrix',
      'matrix*', 'pmatrix*', 'bmatrix*', 'Bmatrix*', 'vmatrix*', 'Vmatrix*',
      'dcases', 'drcases', 'rcases', 'smallmatrix', 'array',
    ];
    for (const env of envs) {
      const session = createKernelSession();
      expect(session.insertStructure({ type: 'matrix', rows: 2, columns: 2, env })).toBe(true);
      const saved = session.save();
      if (!saved.ok) {
        throw new Error(`expected insert(${env}) to save: ${JSON.stringify(saved)}`);
      }
      // 负对照（非 array 环境）：save 后再导入成功、env/结构一致、再次保存稳定。
      const reparsed = createKernelSession();
      expect(reparsed.loadLatex(saved.latex)).toEqual({ ok: true });
      const node = matrixOf(reparsed.getDoc());
      expect(node.env).toBe(env);
      expect(node.columns).toBe(2);
      expect(node.cells).toHaveLength(4);
      expect(reparsed.save()).toEqual(saved);
    }
  });

  it('rejects invalid payloads atomically (no throw, doc/selection/history unchanged)', () => {
    const session = createKernelSession();
    expect(session.insertText('x')).toBe(true);
    const docBefore = session.getDoc();
    const selectionBefore = session.getSelection();
    const canUndoBefore = session.canUndo();

    const badMatrix = (rows: unknown, columns: unknown, env: unknown) =>
      ({ type: 'matrix', rows, columns, env }) as unknown as FormulaStructure;
    const cases: FormulaStructure[] = [
      badMatrix(0, 2, 'matrix'),
      badMatrix(-1, 2, 'matrix'),
      badMatrix(0.5, 2, 'matrix'),
      badMatrix(Number.NaN, 2, 'matrix'),
      badMatrix(Number.POSITIVE_INFINITY, 2, 'matrix'),
      badMatrix('2', 2, 'matrix'),
      badMatrix(undefined, 2, 'matrix'),
      badMatrix([2], 2, 'matrix'),
      badMatrix(2, 1.5, 'matrix'),
      badMatrix(2, Number.NaN, 'matrix'),
      badMatrix(2, 2, 'Matrix'),
      badMatrix(2, 2, 'align'),
      { type: 'matrix', rows: 2, columns: 2 } as unknown as FormulaStructure,
      { type: 'function', name: 'sinn' },
      { type: 'function', name: 7 } as unknown as FormulaStructure,
      { type: 'symbol', command: 'htmlClass' },
      { type: 'symbol', command: 42 } as unknown as FormulaStructure,
      { type: 'operator', command: 'oiintt' } as unknown as FormulaStructure,
      { type: 'operator' } as unknown as FormulaStructure,
      { type: 'bogus' } as unknown as FormulaStructure,
      // 窄字面量并集的运行时守卫（pro0813 §10.3 观察的对称补齐）：
      { type: 'delimiters', open: '{' } as unknown as FormulaStructure,
      { type: 'delimiters', open: undefined } as unknown as FormulaStructure,
      { type: 'delimiters', open: '(', stretchy: 'yes' } as unknown as FormulaStructure,
      { type: 'scripts', role: 'middle' } as unknown as FormulaStructure,
    ];
    for (const structure of cases) {
      expect(session.insertStructure(structure)).toBe(false);
      expect(session.getDoc()).toBe(docBefore);
      expect(session.getSelection()).toEqual(selectionBefore);
      expect(session.canUndo()).toBe(canUndoBefore);
    }
  });

  it('wraps a function with scripts through editing commands', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'function', name: 'sin' })).toBe(true);
    expect(session.insertStructure({ type: 'scripts', role: 'sup' })).toBe(true);
    expect(session.insertText('2')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\sin^{2}' });
  });
});

describe('phase 3: navigation semantics', () => {
  it('moves Tab through matrix cells row-major and exits after the last cell', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\begin{matrix}a&b\\\\c&d\\end{matrix}')).toEqual({ ok: true });
    const node = matrixOf(session.getDoc());
    session.setCaret(node.cells[0].id, 1);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection().rowId).toBe(node.cells[1].id);
    session.setCaret(node.cells[3].id, 1);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: session.getDoc().root.id, offset: 1 });
  });

  it('moves Tab through operator limits then lands after the operator', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'operator', command: 'int' })).toBe(true);
    const operator = operatorOf(session.getDoc());
    expect(session.getSelection().rowId).toBe(operator.sub?.id);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection().rowId).toBe(operator.sup?.id);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: session.getDoc().root.id, offset: 1 });
  });

  it('exits Tab from the single \\lim lower limit', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'operator', command: 'lim' })).toBe(true);
    const operator = operatorOf(session.getDoc());
    expect(operator.sup).toBeUndefined();
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: session.getDoc().root.id, offset: 1 });
  });

  it('moves vertically inside a matrix by column and horizontally in linear order', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\begin{matrix}a&b\\\\c&d\\end{matrix}')).toEqual({ ok: true });
    const node = matrixOf(session.getDoc());
    session.setCaret(node.cells[2].id, 0);
    expect(session.moveCaretUp()).toBe(true);
    expect(session.getSelection().rowId).toBe(node.cells[0].id);
    expect(session.moveCaretDown()).toBe(true);
    expect(session.getSelection().rowId).toBe(node.cells[2].id);
    session.setCaret(node.cells[1].id, 1);
    session.moveCaretRight();
    expect(session.getSelection().rowId).toBe(node.cells[2].id);
    expect(session.getSelection().offset).toBe(0);
    session.setCaret(node.cells[2].id, 0);
    session.moveCaretLeft();
    expect(session.getSelection().rowId).toBe(node.cells[1].id);
    expect(session.getSelection().offset).toBe(1);
  });

  it('moves vertically between operator limits', () => {
    const session = createKernelSession();
    expect(session.insertStructure({ type: 'operator', command: 'sum' })).toBe(true);
    const operator = operatorOf(session.getDoc());
    expect(session.getSelection().rowId).toBe(operator.sub?.id);
    expect(session.moveCaretUp()).toBe(true);
    expect(session.getSelection().rowId).toBe(operator.sup?.id);
    expect(session.moveCaretDown()).toBe(true);
    expect(session.getSelection().rowId).toBe(operator.sub?.id);
  });
});

describe('phase 3: atom spacing around delimiter groups (layout)', () => {
  const metrics = {
    measureText: (_text: string, style: { fontSize: number }) => ({
      width: style.fontSize / 2,
      height: style.fontSize,
    }),
  };

  it('keeps `\\sin(` flush (op|open = 0, QA gap defect regression)', () => {
    const { root } = layoutFormula(mustParse('\\sin(x)'), metrics);
    const [fn, group] = root.children ?? [];
    expect(fn?.kind).toBe('function');
    expect(group?.kind).toBe('delimiters');
    // QA 复现：1/6 em（5.333px @32）间距缺陷已修——现在紧贴。
    expect(group.x - (fn.x + fn.width)).toBe(0);
  });

  it('keeps `\\sin\\left(x\\right)` flush on the same edge rule', () => {
    const { root } = layoutFormula(mustParse('\\sin\\left(x\\right)'), metrics);
    const [fn, group] = root.children ?? [];
    expect(fn?.kind).toBe('function');
    expect(group?.kind).toBe('delimiters');
    expect(group.x - (fn.x + fn.width)).toBe(0);
  });

  it('spaces after the closing edge before a binary (close|bin = 2/9 em)', () => {
    const { root } = layoutFormula(mustParse('2(x)+1'), metrics);
    const [left, group, plus, one] = root.children ?? [];
    expect(left?.kind).toBe('symbol');
    expect(group?.kind).toBe('delimiters');
    expect(plus?.kind).toBe('symbol');
    // 定界符组右缘按闭类：`)` 与 `+` 之间 2/9 em（默认字号 32；浮点累加用容差）。
    expect(plus.x - (group.x + group.width)).toBeCloseTo((2 / 9) * 32, 9);
    // 左缘按开类：ord|open = 0（数字紧贴开括号）；bin|ord = 2/9 恢复正常。
    expect(group.x - (left.x + left.width)).toBe(0);
    expect(one.x - (plus.x + plus.width)).toBeCloseTo((2 / 9) * 32, 9);
  });
});
