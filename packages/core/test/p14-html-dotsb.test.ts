import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { getBigOperator, getSymbol } from '../src/kernel/symbols';
import type { FormulaNode, FormulaOperatorNode } from '../src/kernel/types';
import { layoutOperatorNode } from '../src/layout/operators';
import type { FormulaMetrics, MeasuredLayoutBox } from '../src/layout/types';

/**
 * P14：html/MathML 38 条 + `\DOTSB` 14 条，共 52 条。
 * These cases check command recognition and position-sensitive diagnostics.
 * 断言口径：解析后的节点 value/command、序列化往返、运算符限位与本体装饰布局。
 */

type OkParse = ReturnType<typeof parseLatex> & { ok: true };

function mustParse(source: string): OkParse {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + source + ' ' + JSON.stringify(result.diagnostics));
  }
  return result as OkParse;
}

function save(source: string): string {
  return serializeFormulaDoc(mustParse(source).doc);
}

function firstNode(source: string): FormulaNode {
  return mustParse(source).doc.root.children[0];
}

/** 38 条符号行：[命令, 字形（KaTeX MathML 支）, 类]。 */
const SYMBOL_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  // 冒号关系族 13 条
  ['Colonapprox', '∷≈', 'rel'],
  ['Coloneq', '∷−', 'rel'],
  ['Coloneqq', '∷=', 'rel'],
  ['Colonsim', '∷∼', 'rel'],
  ['Eqcolon', '−∷', 'rel'],
  ['Eqqcolon', '=∷', 'rel'],
  ['colonapprox', ':≈', 'rel'],
  ['coloneq', ':−', 'rel'],
  ['coloneqq', '≔', 'rel'],
  ['colonsim', ':∼', 'rel'],
  ['dblcolon', '∷', 'rel'],
  ['eqcolon', '∹', 'rel'],
  ['eqqcolon', '≕', 'rel'],
  // 否定/变体关系 15 条 + \not / \notin
  ['gvertneqq', '≩', 'rel'],
  ['lvertneqq', '≨', 'rel'],
  ['ngeqq', '≱', 'rel'],
  ['ngeqslant', '≱', 'rel'],
  ['nleqq', '≰', 'rel'],
  ['nleqslant', '≰', 'rel'],
  ['nshortmid', '∤', 'rel'],
  ['nshortparallel', '∦', 'rel'],
  ['nsubseteqq', '⊈', 'rel'],
  ['nsupseteqq', '⊉', 'rel'],
  ['not', '̸', 'rel'],
  ['notin', '∉', 'rel'],
  ['notni', '∌', 'rel'],
  ['varsubsetneq', '⊊', 'rel'],
  ['varsubsetneqq', '⫋', 'rel'],
  ['varsupsetneq', '⊋', 'rel'],
  ['varsupsetneqq', '⫌', 'rel'],
  // 其它
  ['imath', 'ı', 'ord'],
  ['jmath', 'ȷ', 'ord'],
  ['mapsfrom', '↤', 'rel'],
  ['minuso', '⦵', 'bin'],
  ['textregistered', '®', 'ord'],
  ['TeX', 'TeX', 'ord'],
  ['LaTeX', 'LaTeX', 'ord'],
  ['KaTeX', 'KaTeX', 'ord'],
];

/** 11 条大运算符（剩余 3 条为宏）：[命令, 字形, 限位, 装饰]。 */
const OPERATOR_ROWS: ReadonlyArray<readonly [string, string, string, string | undefined]> = [
  ['argmax', 'arg max', 'under-over', undefined],
  ['argmin', 'arg min', 'under-over', undefined],
  ['injlim', 'inj lim', 'under-over', undefined],
  ['liminf', 'lim inf', 'under-over', undefined],
  ['limsup', 'lim sup', 'under-over', undefined],
  ['projlim', 'proj lim', 'under-over', undefined],
  ['plim', 'plim', 'under-over', undefined],
  ['varinjlim', 'lim', 'under-over', 'underrightarrow'],
  ['varliminf', 'lim', 'under-over', 'underline'],
  ['varlimsup', 'lim', 'under-over', 'overline'],
  ['varprojlim', 'lim', 'under-over', 'underleftarrow'],
];

/** 3 条宏：命令 → 展开体（KaTeX macros.ts:383-385）。 */
const MACRO_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['iff', '\\;\\Longleftrightarrow\\;'],
  ['impliedby', '\\;\\Longleftarrow\\;'],
  ['implies', '\\;\\Longrightarrow\\;'],
];

const FONT_SIZE = 32;

/** 固定度量：width = 字符数 × 字号 × 0.5，height = 字号。 */
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize * 0.5, height: style.fontSize }),
};

const subBox = (): MeasuredLayoutBox => ({ kind: 'row', nodeId: 'sub1', x: 0, y: 0, width: 10, height: 8, ascent: 4 });

describe('P14 html/MathML + \\DOTSB batch', () => {
  it('covers 52 entries (38 symbols + 11 operators + 3 macros) without duplicate commands', () => {
    expect(SYMBOL_ROWS.length + OPERATOR_ROWS.length + MACRO_ROWS.length).toBe(52);
    const commands = [...SYMBOL_ROWS.map((row) => row[0]), ...OPERATOR_ROWS.map((row) => row[0])];
    // 符号行内 lvertneqq 仅出现一次（台账 #17）；宏与运算符命令互不复用。
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('registers the 38 symbol rows with their KaTeX MathML glyphs and math classes', () => {
    for (const [command, glyph, mathClass] of SYMBOL_ROWS) {
      const entry = getSymbol(command);
      expect(entry, command).toBeDefined();
      expect(entry!.glyph, command).toBe(glyph);
      expect(entry!.mathClass, command).toBe(mathClass);
    }
  });

  it('parses and round-trips every symbol command', () => {
    for (const [command, glyph] of SYMBOL_ROWS) {
      const source = 'a\\' + command + ' b';
      const result = mustParse(source);
      const middle = result.doc.root.children[1];
      expect(middle, command).toMatchObject({ type: 'symbol', value: glyph, command });
      expect(save(source), command).toBe(source);
    }
  });

  it('registers the 11 big operators with under-over limits and decoration marks', () => {
    for (const [command, glyph, limitsMode, mark] of OPERATOR_ROWS) {
      const entry = getBigOperator(command);
      expect(entry, command).toBeDefined();
      expect(entry!.glyph, command).toBe(glyph);
      expect(entry!.limitsMode, command).toBe(limitsMode);
      expect(entry!.mark, command).toBe(mark);
    }
  });

  it('parses new operators with their lower limit and round-trips', () => {
    for (const [command] of OPERATOR_ROWS) {
      const source = '\\' + command + '_{x}';
      const node = firstNode(source);
      expect(node).toMatchObject({ type: 'operator', command });
      expect((node as FormulaOperatorNode).sub).toBeDefined();
      expect(save(source)).toBe(source);
    }
  });

  it('applies under-over limits so a superscript is legal on the new operators', () => {
    expect(firstNode('\\argmax^{n}')).toMatchObject({ type: 'operator', command: 'argmax' });
    expect(firstNode('\\limsup_{n}^{m}')).toMatchObject({ type: 'operator', command: 'limsup' });
    const reject = parseLatex('\\lim^{n}');
    expect(reject.ok).toBe(false);
    if (!reject.ok) {
      expect(reject.diagnostics[0]).toMatchObject({ type: 'duplicate-script' });
    }
  });

  it('expands the three \\DOTSB macros into the KaTeX bodies and saves the expanded form', () => {
    for (const [command, body] of MACRO_ROWS) {
      const source = 'a\\' + command + ' b';
      expect(save(source)).toBe('a' + body + 'b');
      // 展开后是 spacing + 关系符 + spacing 三件套，并非单一 symbol。
      const children = mustParse(source).doc.root.children;
      expect(children.map((child) => child.type)).toEqual(['symbol', 'spacing', 'symbol', 'spacing', 'symbol']);
    }
  });

  it('draws the var*lim decoration on the operator body without wrapping macros', () => {
    const sup = layoutOperatorNode({ type: 'operator', id: 'op-sup', command: 'varlimsup' }, subBox(), undefined, FONT_SIZE, metrics);
    const glyphSup = sup.children![0];
    expect(glyphSup.text).toBe('lim');
    expect(sup.marks?.map((mark) => mark.role)).toEqual(['overline']);
    const overlineY = Number(sup.marks![0].path.split(' ')[2]);
    expect(overlineY).toBeLessThan(glyphSup.y);

    const inf = layoutOperatorNode({ type: 'operator', id: 'op-inf', command: 'varliminf' }, subBox(), undefined, FONT_SIZE, metrics);
    const glyphInf = inf.children![0];
    expect(inf.marks?.map((mark) => mark.role)).toEqual(['underline']);
    const underlineY = Number(inf.marks![0].path.split(' ')[2]);
    expect(underlineY).toBeGreaterThan(glyphInf.y + glyphInf.height);
  });

  it('stretches the under-arrow to the operator width and keeps limits below it', () => {
    for (const [command, arrow] of [['varinjlim', '→'], ['varprojlim', '←']] as const) {
      const sub = subBox();
      const box = layoutOperatorNode({ type: 'operator', id: 'op-' + command, command }, sub, undefined, FONT_SIZE, metrics);
      const glyph = box.children![0];
      const arrowBox = box.children![1];
      expect(arrowBox.text).toBe(arrow);
      expect(arrowBox.stretch).toBe(true);
      expect(arrowBox.width).toBeCloseTo(glyph.width);
      expect(arrowBox.y).toBeGreaterThan(glyph.y + glyph.height);
      expect(sub.y).toBeGreaterThan(arrowBox.y + arrowBox.height);
      expect(sub.x).toBeCloseTo((box.width - sub.width) / 2);
    }
  });

  it('leaves undecorated operators without marks', () => {
    const box = layoutOperatorNode({ type: 'operator', id: 'op-argmax', command: 'argmax' }, subBox(), undefined, FONT_SIZE, metrics);
    expect(box.marks).toBeUndefined();
    expect(box.children).toHaveLength(2);
  });
});
