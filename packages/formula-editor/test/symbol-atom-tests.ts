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

  it.each(cases)('rejects the literal for \\%s and preserves the selection', (_command, glyph) => {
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

    expect(session.loadLatex('\\text{' + glyph + '}')).toMatchObject({
      ok: false,
      diagnostics: [{ type: 'invalid-character', position: 6 }],
    });
    expectUnchanged();
  });
}
