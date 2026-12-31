// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc, insertTextAtSelection } from '../src/index';
import { render as renderReadonly } from '../src/readonly';
import { getDelimiter } from '../src/kernel/delimiters';
import { canAttachScript, isFormulaCharacter } from '../src/kernel/nodes';
import { leftMathClassOfNode, mathClassOfNode } from '../src/layout/spacing';
import type { FormulaNode } from '../src/kernel/types';

/**
 * P12（5-I12）：bra/ket 5 条 + 两项地基（数学字面 `|`、带参预定义宏）。
 * 断言值独立取自 KaTeX v0.19.1：`macros.ts:920-924`（bra/ket 展开）、
 * `symbols.ts:624`（`|` = math textord U+2223）、`delimiter.ts` 栈集合（`|` 可伸缩）。
 */

const cp = (codePoint: number): string => String.fromCodePoint(codePoint);

function mustParse(source: string): ReturnType<typeof parseLatex> & { ok: true } {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + source + ' ' + JSON.stringify(result.diagnostics));
  }
  return result as ReturnType<typeof parseLatex> & { ok: true };
}

function save(source: string): string {
  return serializeFormulaDoc(mustParse(source).doc);
}

function atoms(source: string): FormulaNode[] {
  return mustParse(source).doc.root.children;
}

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function render(latex: string): Element {
  const result = renderReadonly(latex, { document, metrics: fixedMetrics(), fontSize: 32 });
  if (!result.ok) {
    throw new Error('expected render to succeed: ' + latex + ' ' + JSON.stringify(result.diagnostics));
  }
  return result.element;
}

describe('P12 foundation: typed bar |', () => {
  it('accepts | as a typed character and keeps the source spelling', () => {
    expect(isFormulaCharacter('|')).toBe(true);
    expect(save('|')).toBe('|');
  });

  it('parses | with the KaTeX glyph U+2223 and literal spelling', () => {
    const [bar] = atoms('|');
    expect(bar.type).toBe('symbol');
    const symbol = bar as Extract<FormulaNode, { type: 'symbol' }>;
    expect(symbol.value).toBe(cp(0x2223));
    expect(symbol.literal).toBe('|');
  });

  it('distinguishes | (U+2223) from \\| (U+2225) in both tree and serialization', () => {
    const [bar] = atoms('|');
    const [doubleBar] = atoms('\\|');
    expect((bar as { value: string }).value).toBe(cp(0x2223));
    expect((doubleBar as { value: string }).value).toBe(cp(0x2225));
    expect(save('\\|')).toBe('\\|');
  });

  it('keeps |x| as three atoms (no implicit group) and classes it Ord', () => {
    const children = atoms('|x|');
    expect(children).toHaveLength(3);
    expect(mathClassOfNode(children[0])).toBe('ord');
    expect(leftMathClassOfNode(children[0])).toBe('ord');
    expect(save('|x|')).toBe('|x|');
  });

  it('allows scripts on the typed bar', () => {
    const [base] = atoms('|');
    expect(canAttachScript(base)).toBe(true);
    expect(save('|^2')).toBe('|^{2}');
  });

  it('uses | as a sizeable \\left/\\right argument', () => {
    const doc = mustParse('\\left| x \\right|').doc;
    const [node] = doc.root.children;
    expect(node.type).toBe('delimiters');
    const delimiters = node as Extract<FormulaNode, { type: 'delimiters' }>;
    expect(delimiters.open).toBe('|');
    expect(delimiters.close).toBe('|');
    expect(delimiters.stretchy).toBe(true);
    expect(save('\\left| x \\right|')).toBe('\\left|x\\right|');
  });

  it('accepts | after a size command and rejects mismatched kind', () => {
    const [node] = atoms('\\big|');
    expect(node.type).toBe('delimiterSize');
    expect(save('\\big|')).toBe('\\big|');
    // 不配对放行同样覆盖字面竖线（P11 裁定 1）。
    expect(save('\\left| x \\right)')).toBe('\\left|x\\right)');
  });

  it('reports the literal bar as an ord delimiter entry', () => {
    expect(getDelimiter('|')).toMatchObject({ glyph: cp(0x2223), mathClass: 'ord', sizeable: true });
  });

  it('types | through insertTextAtSelection with the same node shape as parsing', () => {
    const doc = mustParse('').doc;
    const result = insertTextAtSelection(doc, { rowId: doc.root.id, offset: 0 }, '|');
    expect(result.changed).toBe(true);
    const [typed] = result.doc.root.children;
    expect(typed.type).toBe('symbol');
    const symbol = typed as Extract<FormulaNode, { type: 'symbol' }>;
    expect(symbol.value).toBe(cp(0x2223));
    expect(symbol.literal).toBe('|');
    expect(canAttachScript(typed)).toBe(true);
    expect(serializeFormulaDoc(result.doc)).toBe('|');
  });

  it('keeps typed | stable across save and reload (no U+007C drift)', () => {
    const doc = mustParse('').doc;
    const typed = insertTextAtSelection(doc, { rowId: doc.root.id, offset: 0 }, '|').doc;
    const saved = serializeFormulaDoc(typed);
    const reloaded = mustParse(saved).doc;
    const [node] = reloaded.root.children;
    expect((node as { value: string }).value).toBe(cp(0x2223));
    expect((node as { literal?: string }).literal).toBe('|');
    expect(serializeFormulaDoc(reloaded)).toBe(saved);
  });
});

describe('P12 bra/ket macros', () => {
  it('expands \\bra{x} to the KaTeX atom sequence (mathinner dropped)', () => {
    expect(save('\\bra{x}')).toBe('\\langle{x}|');
  });

  it('expands \\ket{x}', () => {
    expect(save('\\ket{x}')).toBe('|{x}\\rangle');
  });

  it('expands \\braket{a|b} keeping the inner bar', () => {
    expect(save('\\braket{a|b}')).toBe('\\langle{a|b}\\rangle');
  });

  it('expands \\Bra{x} to a stretchy pair with a literal bar close', () => {
    const [node] = atoms('\\Bra{x}');
    expect(node.type).toBe('delimiters');
    const delimiters = node as Extract<FormulaNode, { type: 'delimiters' }>;
    expect(delimiters.open).toBe('\\langle');
    expect(delimiters.close).toBe('|');
    expect(delimiters.stretchy).toBe(true);
    expect(save('\\Bra{x}')).toBe('\\left\\langle{x}\\right|');
  });

  it('expands \\Ket{x} to a stretchy pair with a literal bar open', () => {
    const [node] = atoms('\\Ket{x}');
    const delimiters = node as Extract<FormulaNode, { type: 'delimiters' }>;
    expect(delimiters.open).toBe('|');
    expect(delimiters.close).toBe('\\rangle');
    expect(save('\\Ket{x}')).toBe('\\left|{x}\\right\\rangle');
  });

  it('takes a single-token argument without braces', () => {
    expect(save('\\bra\\alpha')).toBe('\\langle{\\alpha}|');
  });

  it('accepts an empty argument', () => {
    expect(save('\\bra{}')).toBe('\\langle{}|');
  });

  it('lets a local \\def override the builtin macro', () => {
    expect(save('\\def\\bra{7}\\bra')).toBe('7');
  });

  it('keeps zero-arg builtins working (no regression)', () => {
    expect(save('\\R')).toBe('\\mathbb{R}');
  });
});

describe('P12 DOM rendering', () => {
  it('draws the typed bar as a U+2223 glyph', () => {
    const svg = render('|x|');
    const texts = Array.from(svg.querySelectorAll('[data-fx-box="symbol"] text'));
    expect(texts.length).toBeGreaterThanOrEqual(2);
    expect(texts[0].textContent).toBe(cp(0x2223));
  });

  it('draws \\Bra as glyph delimiters (open angle, close bar)', () => {
    const svg = render('\\Bra{x}');
    const open = svg.querySelector('[data-fx-role="delimiter-open"]');
    const close = svg.querySelector('[data-fx-role="delimiter-close"]');
    expect(open!.tagName.toLowerCase()).toBe('text');
    expect(open!.textContent).toBe(cp(0x27e8));
    expect(close!.tagName.toLowerCase()).toBe('text');
    expect(close!.textContent).toBe(cp(0x2223));
  });

  it('renders \\big| at 1.2em of the base size', () => {
    const svg = render('\\big|');
    const text = svg.querySelector('[data-fx-box="delimiterSize"] text');
    expect(text).not.toBeNull();
    expect(text!.textContent).toBe(cp(0x2223));
    expect(Number(text!.getAttribute('font-size'))).toBeCloseTo(32 * 1.2);
  });
});
