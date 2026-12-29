import { expect, it } from 'vitest';
import { createKernelSession, parseLatex } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';

function symbolGaps(source: string): [number, number] {
  const parsed = parseLatex(source);
  if (!parsed.ok) {
    throw new Error(JSON.stringify(parsed.diagnostics));
  }
  const { root } = layoutFormula(parsed.doc, {
    measureText: () => ({ width: 16, height: 32 }),
  }, { fontSize: 32 });
  expect(root.children).toHaveLength(3);
  const [left, symbol, right] = root.children!;
  return [symbol.x - left.x - left.width, right.x - symbol.x - symbol.width];
}

export function registerSymbolAtomTests(
  cases: readonly (readonly [string, string])[],
  mathClass: 'rel' | 'bin' | 'ord',
  reference: string,
  textCommandsByGlyph: Readonly<Record<string, string>> = {},
): void {
  it.each(cases)('imports \\%s as one symbol and preserves its spelling', (command, glyph) => {
    const source = 'a\\' + command + ' b';
    const parsed = parseLatex(source);
    if (!parsed.ok) {
      throw new Error(JSON.stringify(parsed.diagnostics));
    }
    expect(parsed.doc.root.children).toHaveLength(3);
    const symbol = parsed.doc.root.children[1];
    expect(symbol).toMatchObject({ type: 'symbol', command, value: glyph });
    expect(mathClassOfNode(symbol)).toBe(mathClass);

    const [left, right] = symbolGaps(source);
    const [referenceLeft, referenceRight] = symbolGaps(reference);
    expect(Math.abs(left - referenceLeft)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(right - referenceRight)).toBeLessThanOrEqual(0.01);

    const first = createKernelSession();
    expect(first.loadLatex(source)).toEqual({ ok: true });
    const saved = first.save();
    expect(saved).toEqual({ ok: true, latex: source });
    if (!saved.ok) {
      throw new Error('Unable to save the imported symbol');
    }
    const reopened = createKernelSession();
    expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
    expect(reopened.getDoc().root.children).toHaveLength(3);
    expect(reopened.getDoc().root.children[1]).toMatchObject({ type: 'symbol', command, value: glyph });
    expect(reopened.save()).toEqual(saved);
  });

  registerLiteralRejectionTests(cases, textCommandsByGlyph);
}

export function registerLiteralRejectionTests(
  cases: readonly (readonly [string, string])[],
  textCommandsByGlyph: Readonly<Record<string, string>> = {},
): void {
  it.each(cases)('checks literal modes for \\%s and preserves the selection on rejection', (_command, glyph) => {
    const session = createKernelSession();
    expect(session.loadLatex('ab')).toEqual({ ok: true });
    session.setCaret(session.getDoc().root.id, 0);
    session.moveCaretRight(true);
    const selection = structuredClone(session.getSelection());
    const doc = structuredClone(session.getDoc());
    expect(selection).toMatchObject({ offset: 1, anchor: { offset: 0 } });

    const expectUnchanged = () => {
      expect(session.getDoc()).toEqual(doc);
      expect(session.getSelection()).toEqual(selection);
      expect(session.save()).toEqual({ ok: true, latex: 'ab' });
    };

    expect(session.insertText(glyph)).toBe(false);
    expectUnchanged();

    expect(session.loadLatex('a' + glyph + 'b')).toMatchObject({
      ok: false,
      diagnostics: [{ type: 'invalid-character', position: 1 }],
    });
    expectUnchanged();

    const text = '\\text{' + glyph + '}';
    const textCommand = textCommandsByGlyph[glyph];
    if (textCommand !== undefined) {
      expect(session.loadLatex(text)).toEqual({ ok: true });
      expect(session.save()).toEqual({ ok: true, latex: '\\text{\\' + textCommand + '}' });
    } else {
      expect(session.loadLatex(text)).toMatchObject({
        ok: false,
        diagnostics: [{ type: 'invalid-character', position: 6 }],
      });
      expectUnchanged();
    }
  });
}

type SymbolClass = 'rel' | 'bin' | 'ord';

export function assertMixedSymbolAtoms(
  commands: readonly (readonly [string, SymbolClass])[],
  glyph: string,
  referenceLatex: string,
) {
  const letters = ['a', 'b', 'c', 'd'];
  const latex = 'a' + commands.map(([command], index) => '\\' + command + ' ' + letters[index + 1]).join('');
  const editor = createKernelSession();
  expect(editor.loadLatex(latex)).toEqual({ ok: true });
  const saved = editor.save();
  expect(saved).toEqual({ ok: true, latex });
  if (!saved.ok) throw new Error('Unable to save the mixed symbols');

  const reopened = createKernelSession();
  expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
  const doc = reopened.getDoc();
  expect(doc.root.children).toHaveLength(commands.length * 2 + 1);
  for (const [index, [command, mathClass]] of commands.entries()) {
    const node = doc.root.children[index * 2 + 1];
    expect(node).toMatchObject({ type: 'symbol', command, value: glyph });
    expect(mathClassOfNode(node)).toBe(mathClass);
  }
  expect(reopened.save()).toEqual(saved);

  const reference = parseLatex(referenceLatex);
  if (!reference.ok) throw new Error('Unable to parse the spacing control');
  const measurer = { measureText: () => ({ width: 16, height: 32 }) };
  const actual = layoutFormula(doc, measurer, { fontSize: 32 }).root.children!;
  const expected = layoutFormula(reference.doc, measurer, { fontSize: 32 }).root.children!;
  expect(actual).toHaveLength(expected.length);
  const gap = (children: typeof actual, next: number) =>
    children[next].x - children[next - 1].x - children[next - 1].width;
  for (let next = 1; next < actual.length; next += 1) {
    expect(Math.abs(gap(actual, next) - gap(expected, next))).toBeLessThanOrEqual(0.01);
  }
}
