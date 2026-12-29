import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import {
  DELIMITER_ENTRIES,
  SIZE_COMMAND_ENTRIES,
  SIZE_TO_MAX_HEIGHT_EM,
  getDelimiter,
  getSizeCommand,
  isFormulaDelimiter,
} from '../src/kernel/delimiters';
import { leftMathClassOfNode, mathClassOfNode } from '../src/layout/spacing';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc } from '../src/index';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * P11（5-I11）：40 条定界符 + 16 条尺寸档。断言值独立取自 KaTeX v0.19.1
 * （symbols.ts `delimiters` / delimiter.ts `sizeToMaxHeight`），以码点锁定易混对。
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

/** 固定度量：width = fontSize/2、height = fontSize（与既有测试同约定）。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

const FONT_SIZE = 32;

function boxAt(source: string, index = 0): FormulaLayoutBox {
  return layoutFormula(mustParse(source), metrics, { fontSize: FONT_SIZE }).root.children![index];
}

describe('delimiter table and P11 size commands', () => {
  it('registers 42 delimiter commands, 34 of them sizeable', () => {
    expect(DELIMITER_ENTRIES).toHaveLength(42);
    expect(DELIMITER_ENTRIES.filter((entry) => entry.sizeable)).toHaveLength(34);
    expect(new Set(DELIMITER_ENTRIES.map((entry) => entry.command)).size).toBe(42);
  });

  it('registers 16 size commands with KaTeX levels and classes', () => {
    expect(SIZE_COMMAND_ENTRIES).toHaveLength(16);
    expect(SIZE_TO_MAX_HEIGHT_EM).toEqual([0, 1.2, 1.8, 2.4, 3.0]);
    expect(SIZE_COMMAND_ENTRIES.every((entry) => entry.level >= 1 && entry.level <= 4)).toBe(true);
    expect(getSizeCommand('biggl')).toMatchObject({ level: 3, mathClass: 'open' });
    expect(getSizeCommand('Biggr')).toMatchObject({ level: 4, mathClass: 'close' });
    expect(getSizeCommand('bigm')).toMatchObject({ level: 1, mathClass: 'rel' });
    expect(getSizeCommand('Big')).toMatchObject({ level: 2, mathClass: 'ord' });
    expect(getSizeCommand('bigx')).toBeUndefined();
  });

  it('locks the codepoints of the confusable delimiter pairs', () => {
    const glyphOf = (command: string): string => getDelimiter('\\' + command)!.glyph;
    expect(glyphOf('lang')).toBe(cp(0x27e8)); // ⟨
    expect(glyphOf('langle')).toBe(cp(0x27e8));
    expect(glyphOf('rang')).toBe(cp(0x27e9)); // ⟩
    expect(glyphOf('lVert')).toBe(cp(0x2225)); // ∥
    expect(glyphOf('rVert')).toBe(cp(0x2225));
    expect(glyphOf('Vert')).toBe(cp(0x2225));
    expect(glyphOf('|')).toBe(cp(0x2225));
    expect(glyphOf('vert')).toBe(cp(0x2223)); // ∣
    expect(glyphOf('lvert')).toBe(cp(0x2223));
    expect(glyphOf('rvert')).toBe(cp(0x2223));
    expect(glyphOf('lBrace')).toBe(cp(0x2983)); // ⦃
    expect(glyphOf('rBrace')).toBe(cp(0x2984)); // ⦄
    expect(glyphOf('llbracket')).toBe(cp(0x27e6)); // ⟦
    expect(glyphOf('rrbracket')).toBe(cp(0x27e7)); // ⟧
    expect(glyphOf('lgroup')).toBe(cp(0x27ee)); // ⟮
    expect(glyphOf('rgroup')).toBe(cp(0x27ef)); // ⟯
    expect(glyphOf('lmoustache')).toBe(cp(0x23b0)); // ⎰
    expect(glyphOf('rmoustache')).toBe(cp(0x23b1)); // ⎱
    expect(glyphOf('lceil')).toBe(cp(0x2308)); // ⌈
    expect(glyphOf('rceil')).toBe(cp(0x2309)); // ⌉
    expect(glyphOf('lfloor')).toBe(cp(0x230a)); // ⌊
    expect(glyphOf('rfloor')).toBe(cp(0x230b)); // ⌋
    expect(glyphOf('ulcorner')).toBe(cp(0x250c)); // ┌
    expect(glyphOf('urcorner')).toBe(cp(0x2510)); // ┐
    expect(glyphOf('llcorner')).toBe(cp(0x2514)); // └
    expect(glyphOf('lrcorner')).toBe(cp(0x2518)); // ┘
    expect(glyphOf('lbrace')).toBe(cp(0x007b)); // {
    expect(glyphOf('rbrace')).toBe(cp(0x007d)); // }
    expect(glyphOf('lbrack')).toBe(cp(0x005b)); // [
    expect(glyphOf('rbrack')).toBe(cp(0x005d)); // ]
    expect(glyphOf('Downarrow')).toBe(cp(0x21d3)); // ⇓
    expect(glyphOf('Uparrow')).toBe(cp(0x21d1)); // ⇑
    expect(glyphOf('Updownarrow')).toBe(cp(0x21d5)); // ⇕
    expect(glyphOf('updownarrow')).toBe(cp(0x2195)); // ↕
    expect(glyphOf('backslash')).toBe(cp(0x005c)); // \
  });

  it('keeps the 8 macro delimiters non-sizeable (KaTeX delimiters map)', () => {
    const notSizeable = ['lBrace', 'rBrace', 'llbracket', 'rrbracket', 'ulcorner', 'urcorner', 'llcorner', 'lrcorner'];
    for (const command of notSizeable) {
      expect(getDelimiter('\\' + command)).toMatchObject({ sizeable: false });
    }
    expect(isFormulaDelimiter('(')).toBe(true);
    expect(isFormulaDelimiter(')')).toBe(true);
    expect(isFormulaDelimiter('\\langle')).toBe(true);
    expect(isFormulaDelimiter('\\middle')).toBe(false);
  });
});

describe('P11 delimiter parse / serialize', () => {
  it('parses a standalone delimiter command as a symbol atom with its class', () => {
    const doc = mustParse('\\langle x \\rangle');
    expect(doc.root.children[0]).toMatchObject({ type: 'symbol', command: 'langle', value: cp(0x27e8) });
    expect(doc.root.children[2]).toMatchObject({ type: 'symbol', command: 'rangle', value: cp(0x27e9) });
    expect(leftMathClassOfNode(doc.root.children[0])).toBe('open');
    expect(leftMathClassOfNode(doc.root.children[2])).toBe('close');
  });

  it('parses \\left … \\right with independent open/close and explicit close', () => {
    const doc = mustParse('\\left\\langle x \\right\\rangle');
    expect(doc.root.children[0]).toMatchObject({
      type: 'delimiters', open: '\\langle', close: '\\rangle', stretchy: true,
    });
    // 不配对组合按 KaTeX 行为放开（裁定：节点显式存 close）。
    const unpaired = mustParse('\\left( x \\right]');
    expect(unpaired.root.children[0]).toMatchObject({ type: 'delimiters', open: '(', close: ']', stretchy: true });
  });

  it('keeps the legacy literal group strict and paired', () => {
    expect(mustParse('(x)').root.children[0]).toMatchObject({ type: 'delimiters', open: '(', close: ')', stretchy: false });
    expect(mustParse('[x]').root.children[0]).toMatchObject({ type: 'delimiters', open: '[', close: ']', stretchy: false });
    expect(mustFail('(x]').type).toBe('unexpected-close');
  });

  it('parses the T5-A null delimiter and rejects unsupported \\left arguments', () => {
    // T5-A／A1：KaTeX 的 `.` 是合法 null delimiter（无字形），不再是拒绝用例。
    expect(mustParse('\\left. x \\right)').root.children[0]).toMatchObject({
      type: 'delimiters',
      open: '.',
      close: ')',
      stretchy: true,
    });
    expect(mustFail('\\left x \\right)').type).toBe('invalid-character');
  });

  it('parses the 16 size commands into one delimiter atom', () => {
    const doc = mustParse('\\bigl( x \\bigr]');
    expect(doc.root.children[0]).toMatchObject({ type: 'delimiterSize', command: 'bigl', level: 1, delimiter: '(' });
    expect(doc.root.children[2]).toMatchObject({ type: 'delimiterSize', command: 'bigr', level: 1, delimiter: ']' });
    for (const command of ['big', 'Big', 'bigg', 'Bigg', 'bigl', 'Bigl', 'biggl', 'Biggl', 'bigr', 'Bigr', 'biggr', 'Biggr', 'bigm', 'Bigm', 'biggm', 'Biggm']) {
      expect(mustParse('\\' + command + '\\langle').root.children[0]).toMatchObject({ type: 'delimiterSize', command });
    }
  });

  it('rejects non-sizeable and non-delimiter size arguments', () => {
    expect(mustFail('\\bigl\\llbracket').type).toBe('invalid-character');
    expect(mustFail('\\big x').type).toBe('invalid-character');
    expect(mustFail('\\big').type).toBe('invalid-character');
    expect(mustFail('\\bigl\\middle').type).toBe('invalid-character');
  });

  it('roundtrips spellings (alias preserved, no control-word gluing)', () => {
    expect(serializeFormulaDoc(mustParse('\\left( x \\right]'))).toBe('\\left(x\\right]');
    expect(serializeFormulaDoc(mustParse('\\left\\langle x\\right\\rangle'))).toBe('\\left\\langle x\\right\\rangle');
    // 开符号是控制字：后继字母须补分隔空格（与行级规则同口径）。
    expect(serializeFormulaDoc(mustParse('\\left\\langle x \\right\\rangle'))).toBe('\\left\\langle x\\right\\rangle');
    expect(serializeFormulaDoc(mustParse('\\lang x \\rang'))).toBe('\\lang x\\rang');
    expect(serializeFormulaDoc(mustParse('\\bigl\\lbrack a \\bigr\\rbrack'))).toBe('\\bigl\\lbrack a\\bigr\\rbrack');
    expect(serializeFormulaDoc(mustParse('\\Bigm\\|'))).toBe('\\Bigm\\|');
    expect(serializeFormulaDoc(mustParse('(x)'))).toBe('(x)');
    expect(serializeFormulaDoc(mustParse('[x]'))).toBe('[x]');
    expect(serializeFormulaDoc(mustParse('\\{x\\}'))).toBe('\\{x\\}');
  });

  it('roundtrips all 42 commands and the 34 sizeable pairs', () => {
    for (const entry of DELIMITER_ENTRIES) {
      const source = '\\' + entry.command;
      const doc = mustParse(source);
      // T7-B14: the standalone relations use ASCII; in fence position they use angle glyphs.
      const glyph = entry.command === 'lt' ? '\u003C' : entry.command === 'gt' ? '\u003E' : entry.glyph;
      expect(doc.root.children[0]).toMatchObject({ type: 'symbol', command: entry.command, value: glyph });
      expect(serializeFormulaDoc(doc)).toBe(source);
      if (entry.sizeable) {
        const paired = mustParse('\\left' + source + ' x \\right' + source);
        expect(paired.root.children[0]).toMatchObject({
          type: 'delimiters', open: source, close: source, stretchy: true,
        });
        // 开符号是控制字时补分隔空格（\langle x）；\{、\| 等非字母控制字不补。
        const spaced = /\\[A-Za-z]+$/.test('\\left' + source) ? ' ' : '';
        expect(serializeFormulaDoc(paired)).toBe('\\left' + source + spaced + 'x\\right' + source);
      } else {
        // 非 sizeable：可作独立原子，但 \left/\right/\big* 实参按 invalid-character 拒绝。
        expect(mustFail('\\left' + source + ' x \\right' + source).type).toBe('invalid-character');
        expect(mustFail('\\big' + source).type).toBe('invalid-character');
      }
    }
    for (const entry of SIZE_COMMAND_ENTRIES) {
      const source = '\\' + entry.command + '(';
      expect(mustParse(source).root.children[0]).toMatchObject({ type: 'delimiterSize', delimiter: '(' });
      expect(serializeFormulaDoc(mustParse(source))).toBe(source);
    }
  });

  it('serializes delimiter atoms with a separating space before a letter', () => {
    expect(serializeFormulaDoc(mustParse('\\langle x'))).toBe('\\langle x');
    expect(serializeFormulaDoc(mustParse('\\langle xy'))).toBe('\\langle xy');
    // 控制字后接非字母（数字/反斜杠/标点）不加空格。
    expect(serializeFormulaDoc(mustParse('\\langle2'))).toBe('\\langle2');
  });
});

describe('P11 delimiter layout', () => {
  it('draws glyph marks for command delimiters', () => {
    const box = boxAt('\\left\\langle x \\right\\rangle');
    expect(box.kind).toBe('delimiters');
    const [open, close] = box.marks!;
    expect(open).toMatchObject({ role: 'delimiter-open', glyph: cp(0x27e8), path: '' });
    expect(close).toMatchObject({ role: 'delimiter-close', glyph: cp(0x27e9), path: '' });
    expect(open.glyphFontSize).toBeGreaterThan(FONT_SIZE);
    expect(open.glyphX).toBeGreaterThan(0);
    expect(close.glyphX).toBeLessThan(box.width);
  });

  it('keeps the legacy path marks for (…) and (…] (zero regression)', () => {
    const paren = boxAt('(x)');
    expect(paren.marks!.every((mark) => mark.glyph === undefined)).toBe(true);
    expect(paren.marks![0].path.startsWith('M ')).toBe(true);
    expect(paren.marks![0].path).toContain(' Q '); // 圆括弧
    const bracketRight = boxAt('\\left( x \\right]');
    expect(bracketRight.marks![0].path).toContain(' Q ');
    expect(bracketRight.marks![1].path).toContain(' V '); // 方括角
  });

  it('sizes a delimiter atom by its KaTeX level', () => {
    const small = boxAt('\\bigl\\langle');
    const bigg = boxAt('\\Biggl\\langle');
    expect(small.kind).toBe('delimiterSize');
    expect(small.text).toBe(cp(0x27e8));
    expect(small.height).toBeCloseTo(FONT_SIZE * SIZE_TO_MAX_HEIGHT_EM[1]);
    expect(bigg.height).toBeCloseTo(FONT_SIZE * SIZE_TO_MAX_HEIGHT_EM[4]);
    expect(bigg.width).toBeGreaterThan(small.width);
  });

  it('gives no automatic spacing around a size delimiter beyond its class', () => {
    const doc = mustParse('a\\bigl(d');
    const open = doc.root.children[1]!;
    expect(mathClassOfNode(open)).toBe('open');
    const rel = mustParse('a\\bigm\\|b').root.children[1]!;
    expect(mathClassOfNode(rel)).toBe('rel');
  });
});