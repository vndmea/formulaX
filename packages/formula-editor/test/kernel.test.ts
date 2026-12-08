import { describe, expect, it } from 'vitest';
import {
  MERGE_INTERVAL_MS,
  createKernelSession,
  parseLatex,
  serializeFormulaDoc,
} from '../src/index';
import type { FormulaDoc, FormulaRow } from '../src/index';

function shape(doc: FormulaDoc): unknown {
  const row = (current: FormulaRow): unknown[] =>
    current.children.map((child) => {
      if (child.type === 'symbol') {
        return child.value;
      }
      if (child.type !== 'frac') {
        throw new Error('Unexpected node in the fraction round-trip fixture');
      }
      return { frac: [row(child.numerator), row(child.denominator)] };
    });
  return row(doc.root);
}

function firstFraction(session: ReturnType<typeof createKernelSession>) {
  const doc = session.getDoc();
  const node = doc.root.children[0];
  if (!node || node.type !== 'frac') {
    throw new Error('expected a fraction at root');
  }
  return node;
}

describe('EDITOR-001 kernel acceptance', () => {
  it('AC01 types text and saves the exact LaTeX', () => {
    const session = createKernelSession();
    expect(session.insertText('x')).toBe(true);
    expect(session.getSelection()).toMatchObject({ offset: 1 });
    expect(session.save()).toEqual({ ok: true, latex: 'x' });
  });

  it('AC02 inserts a fraction, Tabs to the denominator and saves \\frac{a}{b}', () => {
    const session = createKernelSession();
    expect(session.insertFraction()).toBe(true);
    const fraction = firstFraction(session);
    expect(session.getSelection()).toEqual({ rowId: fraction.numerator.id, offset: 0 });
    expect(session.insertText('a')).toBe(true);
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: fraction.denominator.id, offset: 0 });
    expect(session.insertText('b')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
  });

  it('AC03 deleting the only denominator character makes save fail and targets the denominator', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\frac{a}{b}')).toEqual({ ok: true });
    const fraction = firstFraction(session);
    session.setCaret(fraction.denominator.id, 1);
    expect(session.deleteBackward()).toBe(true);
    const save = session.save();
    expect(save).toEqual({
      ok: false,
      reason: 'incomplete',
      target: { rowId: fraction.denominator.id, offset: 0 },
    });
    expect(session.getDoc().root.children[0]).toMatchObject({
      numerator: { children: [{ type: 'symbol', value: 'a' }] },
      denominator: { children: [] },
    });
  });

  it('AC04 undo and redo restore the document and the selection of a deletion', () => {
    const session = createKernelSession();
    session.loadLatex('\\frac{a}{b}');
    const fraction = firstFraction(session);
    session.setCaret(fraction.denominator.id, 1);
    session.deleteBackward();
    expect(session.undo()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: fraction.denominator.id, offset: 1 });
    expect(session.getDoc().root.children[0]).toMatchObject({
      denominator: { children: [{ type: 'symbol', value: 'b' }] },
    });
    expect(session.redo()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: fraction.denominator.id, offset: 0 });
    expect(session.getDoc().root.children[0]).toMatchObject({ denominator: { children: [] } });
  });

  it('AC05 export then import is semantically equivalent and carries no placeholder markers', () => {
    const first = parseLatex('\\frac{a}{b}');
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    const latex = serializeFormulaDoc(first.doc);
    expect(latex).toBe('\\frac{a}{b}');
    const second = parseLatex(latex);
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(shape(second.doc)).toEqual(shape(first.doc));
    expect(latex).not.toMatch(/placeholder|□|_|\{\s*\}/);
  });

  it('AC06 a failed import reports diagnostics and keeps document, selection and history', () => {
    const session = createKernelSession();
    session.insertText('x');
    const doc = session.getDoc();
    const selection = session.getSelection();
    const result = session.loadLatex('\\frac{a}{b');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]).toMatchObject({ type: 'unclosed-group', position: 10 });
      expect(typeof result.diagnostics[0].message).toBe('string');
    }
    expect(session.getDoc()).toBe(doc);
    expect(session.getSelection()).toEqual(selection);
    expect(session.canUndo()).toBe(true);
    expect(session.insertText('y')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'xy' });
  });

  it('AC07 Shift+Tab from an empty denominator returns to the empty numerator', () => {
    const session = createKernelSession();
    session.insertFraction();
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.movePreviousPlaceholder()).toBe(true);
    expect(session.insertText('a')).toBe(true);
    const fraction = firstFraction(session);
    expect(fraction.numerator.children).toMatchObject([{ type: 'symbol', value: 'a' }]);
    expect(fraction.denominator.children).toEqual([]);
    expect(session.save()).toEqual({
      ok: false,
      reason: 'incomplete',
      target: { rowId: fraction.denominator.id, offset: 0 },
    });
  });

  it('AC09 a reopened session rebuilds from the saved string with a fresh history', () => {
    const session = createKernelSession();
    session.loadLatex('\\frac{a}{b}');
    const saved = session.save();
    expect(saved.ok).toBe(true);
    if (!saved.ok) {
      return;
    }
    const reopened = createKernelSession();
    expect(reopened.loadLatex(saved.latex)).toEqual({ ok: true });
    expect(reopened.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
    expect(reopened.canUndo()).toBe(false);
    expect(reopened.undo()).toBe(false);
  });

  it('AC11 empty save fails without touching document or history; a no-target Tab is a no-op', () => {
    const session = createKernelSession();
    expect(session.save()).toEqual({ ok: false, reason: 'empty' });
    expect(session.moveNextPlaceholder()).toBe(false);
    expect(session.canUndo()).toBe(false);
    expect(session.getDoc().root.children).toEqual([]);
    expect(session.loadLatex('   \n\t ')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: false, reason: 'empty' });
    expect(session.insertText('x')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'x' });
  });

  it('AC12 merges fast typing, starts a new transaction at 800 ms and undoes in two steps', () => {
    let now = 0;
    const session = createKernelSession({ now: () => now });
    session.insertText('a');
    now = 100;
    session.insertText('b');
    now = 900;
    expect(MERGE_INTERVAL_MS).toBe(800);
    session.insertText('c');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('ab');
    expect(session.getSelection()).toEqual({ rowId: session.getDoc().root.id, offset: 2 });
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('');
  });

  it('B18 continuous typing merges into one undo step', () => {
    const session = createKernelSession();
    session.insertText('a');
    session.insertText('b');
    session.insertText('c');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('');
    expect(session.canUndo()).toBe(false);
  });

  it('B19 a 799 ms gap merges, 800 ms does not, and rows are independent', () => {
    let now = 0;
    const session = createKernelSession({ now: () => now });
    session.loadLatex('\\frac{a}{b}');
    const fraction = firstFraction(session);
    session.setCaret(fraction.numerator.id, 1);
    session.insertText('x');
    now = 799;
    session.insertText('y');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{a}{b}');

    now = 2000;
    session.setCaret(fraction.numerator.id, 1);
    session.insertText('x');
    now = 2800;
    session.setCaret(fraction.denominator.id, 1);
    session.insertText('z');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{ax}{b}');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{a}{b}');
  });

  it('B20 typing after inserting a structure is its own transaction', () => {
    const session = createKernelSession();
    session.insertText('a');
    session.insertFraction();
    session.insertText('b');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('a\\frac{}{}');
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('a');
  });

  it('B21/B22/B23/B24 delete, caret moves, redo stack and empty stacks follow the rules', () => {
    const session = createKernelSession();
    session.insertText('ab');
    session.moveCaretLeft();
    expect(session.getSelection().offset).toBe(1);
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('');
    expect(session.canUndo()).toBe(false);

    session.insertText('a');
    session.insertText('b');
    expect(session.undo()).toBe(true);
    expect(session.canRedo()).toBe(true);
    session.insertText('c');
    expect(session.canRedo()).toBe(false);

    const empty = createKernelSession();
    expect(empty.undo()).toBe(false);
    expect(empty.redo()).toBe(false);
  });

  it('B25/B27 empty and \\frac{}{} saves fail without writing anything', () => {
    const session = createKernelSession();
    session.loadLatex('\\frac{}{}');
    const numerator = firstFraction(session).numerator;
    expect(session.save()).toEqual({
      ok: false,
      reason: 'incomplete',
      target: { rowId: numerator.id, offset: 0 },
    });
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{}{}');
  });

  it('B17 nested fractions round-trip and Tab order follows document order', () => {
    const parsed = parseLatex('\\frac{\\frac{a}{b}}{c}');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(serializeFormulaDoc(parsed.doc)).toBe('\\frac{\\frac{a}{b}}{c}');

    const session = createKernelSession();
    session.loadLatex('\\frac{\\frac{a}{}}{}');
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.moveNextPlaceholder()).toBe(false);
  });

  it('B28/B45 saves only the normalized LaTeX', () => {
    const session = createKernelSession();
    session.loadLatex('\\frac {a} {b}');
    expect(session.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
  });

  it('B06/B07 malformed imports are rejected atomically', () => {
    const session = createKernelSession();
    session.insertText('q');
    for (const source of ['\\frac{a}{b', '\\frac{a}', '}']) {
      const result = session.loadLatex(source);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.diagnostics.length).toBeGreaterThan(0);
        expect(typeof result.diagnostics[0].position).toBe('number');
      }
      expect(serializeFormulaDoc(session.getDoc())).toBe('q');
    }
  });

  it('B08 a successful import clears history; a later failed import keeps post-import history', () => {
    const session = createKernelSession();
    session.insertText('z');
    expect(session.loadLatex('\\frac{a}{b}')).toEqual({ ok: true });
    expect(session.canUndo()).toBe(false);
    session.insertText('x');
    expect(session.loadLatex('\\frac{a')).toEqual(expect.objectContaining({ ok: false }));
    expect(session.undo()).toBe(true);
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{a}{b}');
    expect(session.canUndo()).toBe(false);
  });

  it('B12/B13 placeholder navigation starts at the caret and never loops', () => {
    const session = createKernelSession();
    session.loadLatex('\\frac{}{}');
    const fraction = firstFraction(session);
    expect(session.getSelection()).toEqual({ rowId: fraction.numerator.id, offset: 0 });
    expect(session.moveNextPlaceholder()).toBe(true);
    expect(session.getSelection()).toEqual({ rowId: fraction.denominator.id, offset: 0 });
    expect(session.moveNextPlaceholder()).toBe(false);

    const second = createKernelSession();
    second.loadLatex('\\frac{a}{}');
    second.setCaret(second.getDoc().root.id, 0);
    expect(second.moveNextPlaceholder()).toBe(true);
    expect(second.getSelection()).toEqual({
      rowId: firstFraction(second).denominator.id,
      offset: 0,
    });
  });

  it('A01 the kernel entry runs without any DOM globals', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
    const parsed = parseLatex('x');
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(serializeFormulaDoc(parsed.doc)).toBe('x');
    }
  });
});
