import { expect, it } from 'vitest';
import { createKernelSession, parseLatex } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';

const cases = [
  ['twoheadleftarrow', '\u219E'], // U+219E
  ['twoheadrightarrow', '\u21A0'], // U+21A0
  ['leftarrowtail', '\u21A2'], // U+21A2
  ['rightarrowtail', '\u21A3'], // U+21A3
] as const;

function relationGaps(source: string): number[] {
  const parsed = parseLatex(source);
  if (!parsed.ok) {
    throw new Error(`Unable to lay out ${source}: ${JSON.stringify(parsed.diagnostics)}`);
  }
  const { root } = layoutFormula(parsed.doc, {
    measureText: () => ({ width: 16, height: 32 }),
  }, { fontSize: 32 });
  const [left, relation, right] = root.children ?? [];
  expect(root.children).toHaveLength(3);
  return [relation.x - left.x - left.width, right.x - relation.x - relation.width];
}

it.each(cases)('imports and lays out \\%s as a single relation and preserves its spelling', (command, glyph) => {
  const source = `a\\${command} b`;
  const parsed = parseLatex(source);
  expect(parsed).toMatchObject({ ok: true });
  if (!parsed.ok) return;

  expect(parsed.doc.root.children).toHaveLength(3);
  const relation = parsed.doc.root.children[1];
  expect(relation).toMatchObject({ type: 'symbol', command, value: glyph });
  expect(mathClassOfNode(relation)).toBe('rel');
  const [referenceLeft, referenceRight] = relationGaps('a=b');
  const [left, right] = relationGaps(source);
  expect(left).toBeCloseTo(referenceLeft, 2);
  expect(right).toBeCloseTo(referenceRight, 2);

  const session = createKernelSession();
  expect(session.loadLatex(source)).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: source });
});

it.each(cases)('rejects the math literal for \\%s without changing the formula or selection', (_command, glyph) => {
  const session = createKernelSession();
  expect(session.loadLatex('ab')).toEqual({ ok: true });
  session.setCaret(session.getDoc().root.id, 0);
  session.moveCaretRight(true);
  const selection = session.getSelection();
  expect(selection).toMatchObject({ offset: 1, anchor: { offset: 0 } });

  expect(session.insertText(glyph)).toBe(false);
  expect(session.getSelection()).toEqual(selection);
  expect(session.save()).toEqual({ ok: true, latex: 'ab' });

  expect(session.loadLatex(`a${glyph}b`)).toMatchObject({
    ok: false,
    diagnostics: [{ type: 'invalid-character', position: 1 }],
  });
  expect(session.getSelection()).toEqual(selection);
  expect(session.save()).toEqual({ ok: true, latex: 'ab' });

  expect(session.loadLatex(`\\text{${glyph}}`)).toMatchObject({
    ok: false,
    diagnostics: [{ type: 'invalid-character', position: 6 }],
  });
  expect(session.getSelection()).toEqual(selection);
  expect(session.save()).toEqual({ ok: true, latex: 'ab' });
});
