import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { getDelimiter } from '../src/kernel/delimiters';
import { isFormulaCharacter } from '../src/kernel/nodes';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc } from '../src/index';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * T5-A（EDITOR-008 已知限制收口）：界符与字面量。
 * KaTeX v0.19.1 oracle：`\left.`/`\big.` 为 null delimiter（无字形）；
 * `<`/`>` 作定界符渲染 `⟨`/`⟩` 且序列化保留原拼写；`/` `.` 为 ord 字面且可挂角标。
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

describe('T5-A delimiter table additions', () => {
  it('registers the four literal delimiter spellings with KaTeX classes', () => {
    expect(getDelimiter('<')).toMatchObject({ glyph: cp(0x27e8), mathClass: 'open', sizeable: true });
    expect(getDelimiter('>')).toMatchObject({ glyph: cp(0x27e9), mathClass: 'close', sizeable: true });
    expect(getDelimiter('/')).toMatchObject({ glyph: '/', mathClass: 'ord', sizeable: true });
    expect(getDelimiter('.')).toMatchObject({ glyph: '', mathClass: 'ord', sizeable: true });
  });
});

describe('T5-A null / literal delimiter arguments', () => {
  it('accepts `.` as a null delimiter on either side', () => {
    expect(mustParse('\\left. x \\right|').root.children[0]).toMatchObject({
      type: 'delimiters',
      open: '.',
      close: '|',
      stretchy: true,
    });
    expect(mustParse('\\left( x \\right.').root.children[0]).toMatchObject({
      type: 'delimiters',
      open: '(',
      close: '.',
      stretchy: true,
    });
    expect(mustParse('\\left. x \\right.').root.children[0]).toMatchObject({
      type: 'delimiters',
      open: '.',
      close: '.',
      stretchy: true,
    });
  });

  it('accepts `<` `>` `/` as delimiter arguments and keeps the source spelling', () => {
    const angle = mustParse('\\left< x \\right>');
    expect(angle.root.children[0]).toMatchObject({ type: 'delimiters', open: '<', close: '>', stretchy: true });
    expect(serializeFormulaDoc(angle)).toBe('\\left<x\\right>');

    const slash = mustParse('\\left/ y \\right/');
    expect(slash.root.children[0]).toMatchObject({ type: 'delimiters', open: '/', close: '/', stretchy: true });
    expect(serializeFormulaDoc(slash)).toBe('\\left/y\\right/');
  });

  it('accepts `.` `<` `/` as size-command arguments', () => {
    expect(mustParse('\\big. x').root.children[0]).toMatchObject({
      type: 'delimiterSize',
      command: 'big',
      delimiter: '.',
    });
    expect(mustParse('\\Big< x \\Big>').root.children[0]).toMatchObject({ command: 'Big', delimiter: '<' });
    expect(serializeFormulaDoc(mustParse('\\big. x'))).toBe('\\big.x');
    expect(serializeFormulaDoc(mustParse('\\Big< x \\Big>'))).toBe('\\Big<x\\Big>');
  });

  it('rejects the still-non-sizeable macros', () => {
    expect(mustFail('\\left\\llbracket x \\right\\rrbracket').type).toBe('invalid-character');
    expect(mustFail('\\left\\lBrace x \\right\\rBrace').type).toBe('invalid-character');
    expect(mustFail('\\left\\ulcorner x \\right\\urcorner').type).toBe('invalid-character');
  });
});

describe('T5-A literal / and . atoms', () => {
  it('parses / and . as ord literals and roundtrips them', () => {
    const divide = mustParse('a/b');
    expect(divide.root.children[1]).toMatchObject({ type: 'symbol', value: '/', literal: '/' });
    expect(serializeFormulaDoc(divide)).toBe('a/b');

    const dot = mustParse('a.b');
    expect(dot.root.children[1]).toMatchObject({ type: 'symbol', value: '.', literal: '.' });
    expect(serializeFormulaDoc(dot)).toBe('a.b');

    expect(mustParse('3.14').root.children.map((node) => (node as { value?: string }).value)).toEqual(['3', '.', '1', '4']);
  });

  it('keeps < / > and \\| behavior unchanged', () => {
    expect(mustParse('a<b').root.children[1]).toMatchObject({ type: 'symbol', value: '<' });
    expect(mustParse('a\\|b').root.children[1]).toMatchObject({ type: 'symbol', command: '|' });
  });

  it('lets / and . attach scripts (KaTeX), while bare < keeps missing-base', () => {
    const slash = mustParse('a/^2').root.children[1];
    expect(slash).toMatchObject({ type: 'scripts', sup: expect.any(Object) });
    expect((slash as { base: { children: Array<{ literal?: string }> } }).base.children[0]).toMatchObject({
      literal: '/',
    });

    expect(mustParse('a.^2').root.children[1]).toMatchObject({ type: 'scripts' });
    expect(mustFail('a<^2').type).toBe('missing-base');
  });

  it('opens / and . for typing (isFormulaCharacter)', () => {
    expect(isFormulaCharacter('/')).toBe(true);
    expect(isFormulaCharacter('.')).toBe(true);
    expect(isFormulaCharacter('\\')).toBe(false);
  });
});

describe('T5-A empty-glyph layout', () => {
  it('draws no marks for a double null delimiter and keeps finite geometry', () => {
    const box = boxAt('\\left. x \\right.');
    expect(box.marks ?? []).toHaveLength(0);
    expect(Number.isFinite(box.width)).toBe(true);
    expect(Number.isFinite(box.height)).toBe(true);
    expect(box.width).toBeGreaterThan(0);
  });

  it('draws only the non-empty side mark', () => {
    const box = boxAt('\\left. x \\right|');
    expect((box.marks ?? []).map((mark) => mark.role)).toEqual(['delimiter-close']);
  });

  it('keeps the size box height for \\big. with no glyph text', () => {
    const box = boxAt('\\big.');
    expect(box.width).toBe(0);
    expect(box.height).toBeCloseTo(FONT_SIZE * 1.2);
    expect(box.text).toBeUndefined();
  });

  it('renders < as the angle-bracket glyph at the size height', () => {
    const box = boxAt('\\big<');
    expect(box.text).toBe(cp(0x27e8));
    expect(box.height).toBeCloseTo(FONT_SIZE * 1.2);
  });
});
