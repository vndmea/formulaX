import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { SIZE_COMMAND_ENTRIES } from '../src/kernel/delimiters';
import { expandLatex } from '../src/kernel/latex/gullet';
import { layoutFormula } from '../src/layout/layout';
import { interAtomGapEm, mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox } from '../src/layout/types';
import { t7b14Atoms } from './t7-b14-ascii-punct-ltgt.cases';

const fontSize = 32;
const thin = fontSize / 6;
const thick = fontSize * 5 / 18;
const metrics = { measureText: () => ({ width: 16, height: 32 }) };

function parsed(latex: string) {
  const result = parseLatex(latex);
  if (!result.ok) throw new Error(latex + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function layout(latex: string, maxWidth?: number) {
  return layoutFormula(parsed(latex), metrics, { fontSize, maxWidth }).root;
}

function expectGaps(row: FormulaLayoutBox, expected: readonly number[]) {
  const boxes = row.children!;
  expect(boxes).toHaveLength(expected.length + 1);
  for (const [index, gap] of expected.entries()) {
    const previous = boxes[index];
    expect(boxes[index + 1].x - previous.x - previous.width).toBeCloseTo(gap, 2);
  }
}

function geometry(latex: string) {
  return JSON.parse(JSON.stringify(layout(latex), (key, value) => key === 'nodeId' ? undefined : value));
}

describe('T7-B14 B14-01: atoms, scripts and spacing', () => {
  it.each(t7b14Atoms)('parses, lays out and roundtrips %s', (spelling, glyph, mathClass) => {
    const latex = 'a' + spelling + ' b';
    const command = spelling === '!' ? undefined : spelling.slice(1);
    const separator = /^[a-z]/i.test(command ?? '') ? ' ' : '';
    const canonical = 'a' + spelling + separator + 'b';
    const doc = parsed(latex);
    expect(doc.root.children).toHaveLength(3);
    const atom = doc.root.children[1];
    expect(atom).toMatchObject({ type: 'symbol', value: glyph });
    expect(atom.type === 'symbol' && atom.command).toBe(command);
    expect(mathClassOfNode(atom)).toBe(mathClass);
    expect(layout(latex).children![1]).toMatchObject({ text: glyph, fontStyle: 'normal' });
    expectGaps(layout(latex), [mathClass === 'rel' ? thick : 0,
      mathClass === 'rel' ? thick : mathClass === 'punct' ? thin : 0]);

    const session = createKernelSession();
    expect(session.loadLatex(latex)).toEqual({ ok: true });
    const saved = session.save();
    expect(saved).toEqual({ ok: true, latex: canonical });
    if (!saved.ok) throw new Error('save failed');
    expect(session.loadLatex(saved.latex)).toEqual({ ok: true });
    expect(session.save()).toEqual(saved);
    expect(geometry(saved.latex)).toEqual(geometry(latex));

    const scripted = 'a' + spelling + '^2_k b';
    const base = parsed(scripted).root.children[1];
    expect(base).toMatchObject({
      type: 'scripts',
      base: { children: [{ type: 'symbol', value: glyph }] },
      sub: { children: [{ value: 'k' }] },
      sup: { children: [{ value: '2' }] },
    });
    expect(mathClassOfNode(base)).toBe(mathClass);
    const scriptedSave = serializeFormulaDoc(parsed(scripted));
    expect(scriptedSave).toBe('a' + spelling + '_{k}^{2}b');
    expect(geometry(scriptedSave)).toEqual(geometry(scripted));
  });

  it.each([
    ['a\\cdotp b', [0, thin]],
    ['a\\ldotp=b', [0, thick, thick]],
    ['a\\cdotp\\ldotp b', [0, thin, thin]],
    ['a\\cdotp\\ldotp^2 b', [0, thin, thin]],
    ['a\\cdotp^2\\ldotp b', [0, thin, thin]],
    ['a\\cdot b', [fontSize * 2 / 9, fontSize * 2 / 9]],
    ['a.b', [0, 0]],
    ['a+!b', [fontSize * 2 / 9, 0, 0]],
    ['a+!^2b', [fontSize * 2 / 9, 0, 0]],
    ['a\\cdotp\\,b', [0, 0, 0]],
  ] as const)('measures the exact joins of %s', (latex, gaps) => {
    expectGaps(layout(latex), gaps);
  });

  it.each([
    'a\\cdotp\\ldotp b',
    'a\\cdotp\\ldotp^2 b',
    'a\\cdotp^2\\ldotp b',
  ])('suppresses punctuation glue in a script or nested group: %s', (body) => {
    const script = layout('x_{' + body + '}').children![0].children![1];
    expectGaps(script, [0, 0, 0]);
    const group = layout('x^{\\mathrm{' + body + '}}').children![0].children![1].children![0];
    expectGaps(group.children![0], [0, 0, 0]);
  });

  it('sets every punctuation class pair in normal and script styles', () => {
    const peers = ['ord', 'op', 'bin', 'rel', 'open', 'close'] as const;
    for (const peer of peers) {
      expect(interAtomGapEm(peer, 'punct')).toBe(0);
      expect(interAtomGapEm('punct', peer)).toBe(peer === 'rel' ? 5 / 18 : 1 / 6);
      expect(interAtomGapEm(peer, 'punct', true)).toBe(0);
      expect(interAtomGapEm('punct', peer, true)).toBe(0);
    }
    expect(interAtomGapEm('punct', 'punct')).toBe(1 / 6);
    expect(interAtomGapEm('punct', 'punct', true)).toBe(0);
  });

  it('keeps explicit space, line boundaries, text punctuation and factorial input distinct', () => {
    expect(layout('a\\!b').children![1]).toMatchObject({ kind: 'spacing', width: -thin });
    expect(layout('a\\cdotp\\,b').children![2]).toMatchObject({ kind: 'spacing', width: thin });
    expect(layout('a\\cdotp b', 32).children![2].x).toBe(8);
    expectGaps(layout('\\text{a.!b}').children![0].children![0], [0, 0, 0]);
    expect(serializeFormulaDoc(parsed('0! = 1'))).toBe('0!=1');
    expect(geometry('a\\lt b')).toEqual(geometry('a<b'));
    expect(geometry('a\\gt b')).toEqual(geometry('a>b'));
  });
});

describe('T7-B14 B14-02: delimiters, macros and matrix lexer boundaries', () => {
  const sizeCases = SIZE_COMMAND_ENTRIES.flatMap(({ command, mathClass, level }) => [
    [command, '\\lt', '<', '\u27E8', mathClass, level],
    [command, '\\gt', '>', '\u27E9', mathClass, level],
  ] as const);

  it.each(sizeCases)('sizes %s %s like its literal fence', (size, alias, literal, glyph, mathClass, level) => {
    const atom = '\\' + size + alias;
    const latex = 'a' + atom + ' b';
    const doc = parsed(latex);
    expect(doc.root.children[1]).toMatchObject({ type: 'delimiterSize', delimiter: alias, level });
    expect(mathClassOfNode(doc.root.children[1])).toBe(mathClass);
    expect(layout(latex).children![1]).toMatchObject({ text: glyph });
    expect(geometry(latex)).toEqual(geometry('a\\' + size + literal + 'b'));
    expect(serializeFormulaDoc(doc)).toBe(latex);
    expect(serializeFormulaDoc(parsed(atom + '^2'))).toBe(atom + '^{2}');
    expect(geometry(atom + '^2')).toEqual(geometry('\\' + size + literal + '^2'));
  });

  it.each([
    ['\\left\\lt a\\middle\\gt b\\right\\gt', '\\left<a\\middle>b\\right>', '\\left\\lt a\\middle\\gt b\\right\\gt'],
    ['\\left\\lt \\frac{a}{b}\\middle\\gt c\\right\\gt^2', '\\left<\\frac{a}{b}\\middle>c\\right>^2', '\\left\\lt\\frac{a}{b}\\middle\\gt c\\right\\gt^{2}'],
    ['\\left.\\frac{a}{b}\\middle\\lt^2 c\\right\\gt', '\\left.\\frac{a}{b}\\middle<^2c\\right>', '\\left.\\frac{a}{b}\\middle\\lt^{2}c\\right\\gt'],
    ['\\left\\lt a\\right.', '\\left<a\\right.', '\\left\\lt a\\right.'],
  ])('retains fence arguments and layout for %s', (latex, literal, canonical) => {
    expect(geometry(latex)).toEqual(geometry(literal));
    const saved = serializeFormulaDoc(parsed(latex));
    expect(saved).toBe(canonical);
    expect(geometry(saved)).toEqual(geometry(latex));
  });

  it.each([
    ['\\def\\foo#1{\\# #1}\\foo{a}', '\\#a'],
    ['\\def\\foo#1{\\text{\\#}#1}\\foo{a}', '\\text{\\#}a'],
    ['\\let\\fxeq=\\lt a\\fxeq b', 'a\\lt b'],
    ['\\#1', '\\#1'],
    ['\\begin{matrix}a\\&b&c\\end{matrix}', '\\begin{matrix}a\\&b&c\\end{matrix}'],
  ])('expands and roundtrips %s without reinterpreting escaped tokens', (source, expected) => {
    const result = expandLatex(source);
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.posMap).toHaveLength(result.text.length);
    expect(result.posMap.every((position) => position >= 0 && position < source.length)).toBe(true);
    const control = /\\[#&]|\\lt/.exec(result.text);
    expect(control).not.toBeNull();
    if (!control) throw new Error('missing control token');
    expect(result.posMap[control.index]).toBe(source.indexOf(control[0]));
    expect(serializeFormulaDoc(parsed(source))).toBe(expected);
  });

  it('keeps escaped ampersand inside the first matrix cell', () => {
    expect(parsed('\\begin{matrix}a\\&b&c\\end{matrix}').root.children[0]).toMatchObject({
      type: 'matrix', columns: 2,
      cells: [{ children: [{ value: 'a' }, { command: '&', value: '&' }, { value: 'b' }] }, { children: [{ value: 'c' }] }],
    });
  });
});

describe('T7-B14 B14-04 and B14-05: text fonts and rejection boundaries', () => {
  it.each(['text', 'textbf', 'textit', 'textnormal', 'textrm', 'textsf', 'texttt'])(
    'roundtrips all five escapes and keeps the text style in \\%s', (command) => {
      const latex = '\\' + command + '{a\\#\\$\\%\\&\\_ b}';
      const doc = parsed(latex);
      expect(serializeFormulaDoc(doc)).toBe(latex);
      const glyphs = layout(latex).children![0].children![0].children!;
      expect(glyphs.map((box) => box.text)).toEqual(['a', '#', '$', '%', '&', '_', ' ', 'b']);
      for (const glyph of glyphs) {
        expect(glyph.fontFamily).toBe(glyphs[0].fontFamily);
        expect(glyph.fontStyle).toBe(command === 'textit' ? 'italic' : 'normal');
        expect(glyph.fontWeight).toBe(command === 'textbf' ? 700 : undefined);
      }
    },
  );

  it.each([
    ['a#b', 'invalid-character', 1], ['a#1', 'invalid-character', 1], ['a$b', 'invalid-character', 1],
    ['\\text{a%b}', 'unclosed-group', 10],
    ['a&b', 'invalid-character', 1], ['a,b', 'invalid-character', 1], ['a;b', 'invalid-character', 1],
    ...['#', '$', '&', '_'].map((glyph) => ['\\text{a' + glyph + 'b}', 'invalid-character', 7] as const),
    ['\\text{a\\lt b}', 'unsupported-command', 7],
    ['\\colorbox{red}{\\#}', 'unsupported-command', 15],
    ['<^2', 'missing-base', 1], ['>_2', 'missing-base', 1],
    ['\\left\\lt^2x\\right\\gt', 'missing-base', 8], ['\\middle\\gt', 'unexpected-close', 0],
    ['\\def\\a{\\text{\\lt}}\\a', 'unsupported-command', 13],
  ] as const)('preserves the error type and source offset for %s', (latex, type, position) => {
    expect(parseLatex(latex)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  it.each([['a%b', 'a'], ['a% comment\nb', 'ab']])('consumes the comment in %j', (source, canonical) => {
    expect(serializeFormulaDoc(parsed(source))).toBe(canonical);
  });

  it('preserves a text selection and its history after failed input and paste', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\textbf{ab}')).toEqual({ ok: true });
    const text = session.getDoc().root.children[0];
    if (text.type !== 'text') throw new Error('text node expected');
    session.setCaret(text.content.id, 1);
    expect(session.insertText('#$%&_')).toBe(true);
    expect(session.undo()).toBe(true);
    session.setRange({ rowId: text.content.id, offset: 0 }, { rowId: text.content.id, offset: 1 });
    const selection = session.getSelection();
    const previous = session.getDoc();
    const history = [session.canUndo(), session.canRedo()];
    expect(session.pasteLatex('\\#\\frac{a}{b}')).toMatchObject({ ok: false, diagnostics: [{ position: 2 }] });
    expect(session.loadLatex('\\text{a_b}')).toMatchObject({ ok: false, diagnostics: [{ position: 7 }] });
    expect(session.insertStructure({ type: 'frac' })).toBe(false);
    expect(session.getSelection()).toEqual(selection);
    expect(session.getDoc()).toEqual(previous);
    expect([session.canUndo(), session.canRedo()]).toEqual(history);
    expect(session.pasteLatex('\\# $ \\% & \\_')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\textbf{\\# \\$ \\% \\& \\_b}' });
    expect(serializeFormulaDoc(parsed('a_b'))).toBe('a_{b}');
  });
});
