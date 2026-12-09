import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';

function load(source: string) {
  const session = createKernelSession();
  expect(session.loadLatex(source)).toEqual({ ok: true });
  return session;
}

describe('EDITOR-003 structural editing', () => {
  it.each([
    ['\\sqrt[3]{\\frac{a}{b}}', '\\sqrt[3]{\\frac{a}{b}}'],
    ['x^2_n', 'x_{n}^{2}'],
    ['{ab}^{2}', '{ab}^{2}'],
    ['{x^2}^3', '{x^{2}}^{3}'],
    ['{+}^2', '{+}^{2}'],
    ['\\frac{a}{b}^2', '\\frac{a}{b}^{2}'],
    ['[\\frac{a}{b}]', '[\\frac{a}{b}]'],
    ['\\left[\\frac{a}{b}\\right]', '\\left[\\frac{a}{b}\\right]'],
  ])('AC01, AC02 and AC04 load, save, and reopen %s', (source, expected) => {
    const session = load(source);
    expect(session.save()).toEqual({ ok: true, latex: expected });
    expect(load(expected).save()).toEqual(session.save());
  });

  it('AC02 and AC04 diagnose failed imports without discarding state', () => {
    const session = load('xy');
    session.insertText('z');
    session.moveCaretLeft(true);
    const snapshot = session.getDoc();
    const selection = session.getSelection();
    expect(session.loadLatex('x^2^3')).toMatchObject({
      ok: false, diagnostics: [{ type: 'duplicate-script', position: 3 }],
    });
    expect(session.loadLatex('^2')).toMatchObject({
      ok: false, diagnostics: [{ type: 'missing-base', position: 0 }],
    });
    expect(session.loadLatex('\\left(x')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 7 }],
    });
    expect(session.getDoc()).toBe(snapshot);
    expect(session.getSelection()).toEqual(selection);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'xy' });
    expect(load('()').save()).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it('AC03 fills and locates the required root slots', () => {
    const session = createKernelSession();
    session.insertStructure({ type: 'radical', indexed: true });
    const index = session.getSelection().rowId;
    session.insertText('3');
    expect(session.moveNextPlaceholder()).toBe(true);
    const body = session.getSelection().rowId;
    expect(body).not.toBe(index);
    session.insertText('x');
    expect(session.save()).toEqual({ ok: true, latex: '\\sqrt[3]{x}' });
    session.deleteBackward();
    expect(session.save()).toEqual({ ok: false, reason: 'incomplete', target: { rowId: body, offset: 0 } });
    expect(session.getDoc().root.children[0]).toMatchObject({ index: { children: [{ value: '3' }] } });
  });

  it('AC05 wraps a selected compound base and restores the selection on undo', () => {
    const session = load('abc');
    const rowId = session.getDoc().root.id;
    session.setRange({ rowId, offset: 2 }, { rowId, offset: 0 });
    const original = session.getSelection();
    expect(session.insertStructure({ type: 'scripts', role: 'sup' })).toBe(true);
    session.insertText('2');
    expect(session.save()).toEqual({ ok: true, latex: '{ab}^{2}c' });
    expect(session.undo()).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'abc' });
    expect(session.getSelection()).toEqual(original);

    for (const [source, expected] of [['+', '{+}^{3}'], ['x^2', '{x^{2}}^{3}']]) {
      const selected = load(source);
      selected.selectAll();
      expect(selected.insertStructure({ type: 'scripts', role: 'sup' })).toBe(true);
      selected.insertText('3');
      expect(selected.save()).toEqual({ ok: true, latex: expected });
      expect(load(expected).save()).toEqual(selected.save());
    }
  });

  it('AC06 scales the scripts and keeps root marks over the whole body', () => {
    const parsed = parseLatex('a\\sqrt[3]{x_{n}^{2}}');
    if (!parsed.ok) {
      throw new Error('Invalid fixture');
    }
    const metrics = { measureText: (_text: string, style: { fontSize: number }) => ({
      width: style.fontSize / 2,
      height: style.fontSize,
    }) };
    const { root } = layoutFormula(parsed.doc, metrics);
    const radical = root.children?.[1]!;
    expect(radical.kind).toBe('radical');
    expect(radical.x).toBeGreaterThan(0);
    const body = radical.children?.[1]!;
    const scripts = body.children?.[0]!;
    const [base, sub, sup] = scripts.children!;
    expect(sup.y + sup.height).toBeLessThan(base.y + base.height / 2);
    expect(sub.y).toBeGreaterThan(base.y + base.height / 2);
    expect(radical.marks?.[0]).toMatchObject({ role: 'radical-sign' });
    expect(radical.x + radical.width).toBeGreaterThan(body.x + body.width);
  });
});

describe('EDITOR-004 selection and clipboard core', () => {
  it('AC01 replaces a reverse selection and restores both endpoints on undo', () => {
    const session = load('abcd');
    const rowId = session.getDoc().root.id;
    session.setRange({ rowId, offset: 3 }, { rowId, offset: 1 });
    session.insertText('x');
    expect(session.save()).toEqual({ ok: true, latex: 'axd' });
    session.undo();
    expect(session.getSelection()).toEqual({ rowId, offset: 1, anchor: { rowId, offset: 3 } });
    session.redo();
    expect(session.getSelection()).toEqual({ rowId, offset: 2 });
  });

  it('AC02 promotes a cross-slot selection to the common row', () => {
    const session = load('a\\frac{b}{c}d');
    const root = session.getDoc().root;
    const fraction = root.children[1];
    if (fraction.type !== 'frac') {
      throw new Error('Expected a fraction');
    }
    const anchor = { rowId: fraction.numerator.id, offset: 0 };
    session.setRange(anchor, { rowId: fraction.denominator.id, offset: 1 });
    expect(session.copySelection()).toEqual({ ok: true, latex: '\\frac{b}{c}' });
    session.setRange(anchor, { rowId: root.id, offset: 3 });
    expect(session.copySelection()).toEqual({ ok: true, latex: '\\frac{b}{c}d' });
  });

  it.each(['deleteBackward', 'deleteForward'] as const)('AC03 stages structural deletion with %s', (action) => {
    const session = load('a\\frac{b}{c}d');
    const root = session.getDoc().root;
    session.setCaret(root.id, action === 'deleteBackward' ? 2 : 1);
    expect(session[action]()).toBe(false);
    expect(session.canUndo()).toBe(false);
    const selection = session.getSelection();
    expect(session.copySelection()).toEqual({ ok: true, latex: '\\frac{b}{c}' });
    expect(session[action]()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'ad' });
    session.undo();
    expect(session.getSelection()).toEqual(selection);
  });

  it('AC04 pastes atomically, preserving editable placeholders', () => {
    const session = load('x');
    session.selectAll();
    const selection = session.getSelection();
    const doc = session.getDoc();
    expect(session.pasteLatex('   ')).toEqual({ ok: true });
    expect(session.pasteLatex('\\sqrt{x')).toMatchObject({ ok: false });
    expect(session.getSelection()).toEqual(selection);
    expect(session.getDoc()).toBe(doc);
    expect(session.canUndo()).toBe(false);
    expect(session.pasteLatex('\\frac{}{}')).toEqual({ ok: true });
    session.selectAll();
    expect(session.copySelection()).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(serializeFormulaDoc(session.getDoc())).toBe('\\frac{}{}');
  });

  it('AC05 wraps between root items and retains oversize structures', () => {
    const session = load('a+\\sqrt{abc}bcd');
    const doc = session.getDoc();
    const metrics = { measureText: () => ({ width: 10, height: 20 }) };
    const narrow = layoutFormula(doc, metrics, { maxWidth: 25 });
    // 阶段三 S2：原子间距（ord|bin = 2/9em）计入行宽后，"a+" 在 25px 内放不下，
    // 折行点前移；折行与超宽结构保持的断言意图不变。
    expect(narrow.lines.map(({ start, end }) => [start, end])).toEqual([[0, 1], [1, 2], [2, 3], [3, 5], [5, 6]]);
    expect(narrow.width).toBeGreaterThan(25);
    expect(serializeFormulaDoc(doc)).toBe('a+\\sqrt{abc}bcd');
  });
});
