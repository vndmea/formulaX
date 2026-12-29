import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { getChildRows } from '../src/kernel/nodes';
import { layoutFormula } from '../src/layout/layout';
import { demotedBinaryIndices, interAtomGapEm, mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox, MeasuredLayoutBox } from '../src/layout/types';
import { textFontCommands } from './t7-b15-text-letters.cases';

const classes = ['ord', 'op', 'bin', 'rel', 'open', 'close', 'punct', 'inner'] as const;
const regular = [
  [0, 3, 4, 5, 0, 0, 0, 3],
  [3, 3, 4, 5, 0, 3, 0, 3],
  [4, 4, 4, 5, 4, 0, 0, 4],
  [5, 5, 5, 5, 0, 0, 0, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 3, 4, 5, 0, 0, 0, 3],
  [3, 3, 3, 5, 3, 3, 3, 3],
  [3, 3, 4, 5, 3, 0, 3, 3],
];
const script = [
  [0, 3, 4, 5, 0, 0, 0, 0],
  [3, 3, 4, 5, 0, 3, 0, 0],
  [4, 4, 4, 5, 4, 0, 0, 0],
  [5, 5, 5, 5, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 3, 4, 5, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 3, 0, 0, 0, 0, 0, 0],
];
const fontSize = 32;
const metrics = { measureText: () => ({ width: 16, height: 32 }) };

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function boxes(source: string, displayMode?: boolean, maxWidth?: number) {
  return layoutFormula(parse(source), metrics, { fontSize, displayMode, maxWidth }).root.children!;
}

function gap(left: FormulaLayoutBox, right: FormulaLayoutBox) {
  return right.x - (left.x + left.width);
}

function assertGaps(items: FormulaLayoutBox[], units: number[], size = fontSize) {
  expect(items).toHaveLength(units.length + 1);
  for (const [i, value] of units.entries()) {
    expect(gap(items[i], items[i + 1])).toBeCloseTo(value * size / 18, 3);
  }
}

function baseline(box: FormulaLayoutBox) {
  return box.y + (box as MeasuredLayoutBox).ascent;
}

const samples = [
  ['mathord', '1\\mathord{\\colon}2', '1\\mathord{\\colon}2', 'ord', 1],
  ['mathop', '\\mathop{\\star}^b_a', '\\mathop{\\star}_{a}^{b}', 'op', 0],
  ['mathbin', 'a\\mathbin+b', 'a\\mathbin{+}b', 'bin', 1],
  ['mathrel', 'a\\mathrel=b', 'a\\mathrel{=}b', 'rel', 1],
  ['mathopen', '\\mathopen\\lt b', '\\mathopen{\\lt}b', 'open', 0],
  ['mathclose', 'b\\mathclose\\gt', 'b\\mathclose{\\gt}', 'close', 1],
  ['mathpunct', 'a\\mathpunct{-}b', 'a\\mathpunct{-}b', 'punct', 1],
  ['mathinner', 'a\\mathinner{x}b', 'a\\mathinner{x}b', 'inner', 1],
  ['operatorname*', '\\operatorname *{Foo}_i^j', '\\operatorname*{Foo}_{i}^{j}', 'op', 0],
  ['operatornamewithlimits', '\\operatornamewithlimits{sin}\\limits', '\\operatornamewithlimits{sin}\\limits', 'op', 0],
  ['stackrel', 'a\\stackrel t=b', 'a\\stackrel{t}{=}b', 'rel', 1],
  ['mod', 'a\\mod nb', 'a\\mod{n}b', 'ord', 1],
] as const;

describe('T7-B18 import and editing', () => {
  it.each(samples)('round-trips \\%s as an editable atom', (command, source, saved, cls, index) => {
    const doc = parse(source);
    const node = doc.root.children[index];
    expect(node).toMatchObject(command === 'mod' ? { type: 'mod' } : { command });
    expect(mathClassOfNode(node)).toBe(cls);
    expect(getChildRows(node).length).toBeGreaterThan(0);
    expect(serializeFormulaDoc(doc)).toBe(saved);
    expect(serializeFormulaDoc(parse(saved))).toBe(saved);
  });

  it('preserves nested content, ordinary names and earlier commands', () => {
    const source = '\\mathord{\\mathrel{=}}\\mathinner{\\frac{x}{y}}\\mod{a+b}^{2}';
    expect(serializeFormulaDoc(parse(source))).toBe(source);
    expect(serializeFormulaDoc(parse('\\operatorname{Foo}_i^j\\operatorname{sin}\\overset{x}{y}\\underset{x}{y}\\bmod')))
      .toBe('\\operatorname{Foo}_{i}^{j}\\sin\\overset{x}{y}\\underset{x}{y}\\bmod');
    expect(parseLatex('\\left\\mathopen{x}')).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character' }] });
    for (const word of ['pmod', 'pod']) {
      expect(parseLatex('\\' + word + '{n}')).toMatchObject({ ok: false, diagnostics: [{ type: 'unsupported-command', position: 0 }] });
    }
  });

  it('edits and pastes into the name without dirtying history on rejection', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\operatorname*{Foo}')).toEqual({ ok: true });
    const [node] = session.getDoc().root.children;
    const body = getChildRows(node)[0].row;
    session.setCaret(body.id, 3);
    const before = session.getSelection();
    expect(session.insertText('3')).toBe(false);
    expect(session.pasteLatex('A 2')).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 1 }] });
    expect(session.pasteLatex('\\frac{x}{y}')).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 0 }] });
    expect(session.getSelection()).toEqual(before);
    expect(session.canUndo()).toBe(false);
    session.setRange({ rowId: body.id, offset: 0 }, before);
    expect(session.copySelection()).toEqual({ ok: true, latex: 'Foo' });
    session.deleteBackward();
    expect(session.save()).toEqual({ ok: false, reason: 'incomplete', target: { rowId: body.id, offset: 0 } });
    expect(session.pasteLatex('Bar')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\operatorname*{Bar}' });
    session.undo();
    session.undo();
    expect(session.save()).toEqual({ ok: true, latex: '\\operatorname*{Foo}' });
    session.redo();
    session.redo();
    expect(session.save()).toEqual({ ok: true, latex: '\\operatorname*{Bar}' });
  });

  it('keeps limit slots on the custom operator when added interactively', () => {
    const session = createKernelSession();
    session.loadLatex('\\mathop{x}');
    const root = session.getDoc().root;
    session.setCaret(root.id, 1);
    expect(session.insertStructure({ type: 'scripts', role: 'sup' })).toBe(true);
    expect(session.insertText('y')).toBe(true);
    expect(session.getDoc().root.children[0]).toMatchObject({ type: 'customOperator', sup: { type: 'row' } });
    expect(session.save()).toEqual({ ok: true, latex: '\\mathop{x}^{y}' });
  });
});

describe.each([{ name: 'regular', matrix: regular, compact: false }, { name: 'script', matrix: script, compact: true }])(
  'T7-B18 $name spacing matrix',
  ({ matrix, compact }) => {
    for (const [i, left] of classes.entries()) {
      it.each(classes.map((right, j) => ({ right, mu: matrix[i][j] })))(
        left + ' to $right uses $mu mu', ({ right, mu }) => {
          expect(interAtomGapEm(left, right, compact) * fontSize).toBeCloseTo(mu * fontSize / 18, 3);
        },
      );
    }
  },
);

it.each([
  ['\\mathbin{+}b', [0], [0]],
  ['a\\mathbin{+}', [1], [0]],
  ['a\\mathbin{+}=b', [1], [0, 5, 5]],
  ['a\\mathbin{+}\\colon b', [1], [0, 0, 3]],
  ['a\\mathbin{+}b', [], [4, 4]],
  ['a+\\mathbin{+}b', [2], [4, 4, 0]],
  ['a\\mathbin{+}+b', [], [4, 4, 4]],
  ['a\\mathbin{+}\\mathbin{\\ast}b', [2], [4, 4, 0]],
  ['\\mathbin{+}\\mathbin{\\ast}b', [0], [4, 4]],
  ['a\\mathbin{+}\\bmod b', [2], [4, 4, 0]],
] as const)('T7-B18 resolves binary neighbors in %s', (source, demoted, mu) => {
  expect([...demotedBinaryIndices(parse(source).root.children)]).toEqual(demoted);
  assertGaps(boxes(source), [...mu]);
});

it('classifies subrows, scripts, explicit spaces and wraps independently of soft breaks', () => {
  const [group] = boxes('(\\mathbin{+}b)');
  assertGaps(group.children![0].children!, [0]);
  const [scriptBox] = boxes('x_{a\\mathbin{+}_{i}b}');
  assertGaps(scriptBox.children![1].children!, [4, 4], fontSize * 0.68);
  expect([...demotedBinaryIndices(parse('a\\,\\mathbin{+}\\,\\colon b').root.children)]).toEqual([2]);
  expect([...demotedBinaryIndices(parse('a\\\\\\mathbin{+}b').root.children)]).toEqual([2]);
  const [, wrapped, right] = boxes('{aa}\\mathbin{+}b', true, 42);
  assertGaps([wrapped, right], [4]);
  assertGaps(boxes('1\\mathord{\\colon}2'), [0, 0]);
  assertGaps(boxes('a\\mathinner{x}b'), [3, 3]);
  assertGaps(boxes('x_{a\\mathinner{x}b}')[0].children![1].children!, [0, 0], fontSize * 0.68);
  assertGaps(boxes('x_{a\\mathinner{x}\\sin b}')[0].children![1].children!, [0, 3, 3], fontSize * 0.68);
  assertGaps(boxes('x_{a\\mathrel{=}b}')[0].children![1].children!, [5, 5], fontSize * 0.68);
});

describe.each(['mathop{x}', 'operatorname*{Foo}', 'operatornamewithlimits{Foo}'])('T7-B18 %s limits', (head) => {
  it.each([true, false, 'script'] as const)('positions limit overrides for %s', (mode) => {
    for (const override of ['', '\\limits', '\\nolimits']) {
      const command = '\\' + head + override + '_i^j';
      const [top] = boxes(mode === 'script' ? 'x_{' + command + '}' : command, mode !== false);
      const op = mode === 'script' ? top.children![1].children![0] : top;
      const [base, sub, sup] = op.children!;
      const size = mode === 'script' ? fontSize * 0.68 : fontSize;
      const stacked = override === '\\limits' || (override === '' && mode === true && !head.startsWith('mathop'));
      expect(sub.children![0].fontSize).toBeCloseTo(size * 0.68, 3);
      if (stacked) {
        expect(base.y - sup.y - sup.height).toBeCloseTo(size * 0.1, 3);
        expect(sub.y - base.y - base.height).toBeCloseTo(size * 0.1, 3);
        expect(base.x + base.width / 2).toBeCloseTo(sub.x + sub.width / 2, 3);
      } else {
        expect(sub.x - base.x - base.width).toBeCloseTo(size * 0.07, 3);
        expect(sup.x).toBe(sub.x);
      }
      expect(baseline(op)).toBeCloseTo(baseline(base), 3);
    }
  });

  it('adds no side padding if there is no script', () => {
    const [op] = boxes('\\' + head + '\\nolimits');
    expect(op.width).toBe(op.children![0].width);
  });
});

it('T7-B18 lays out stacks at the base baseline and preserves their external relation class', () => {
  for (const source of ['a\\stackrel{long}{=}b', 'a\\stackrel{x}{a=b}b']) {
    const nodes = boxes(source);
    const stack = nodes[1];
    const [note, base] = stack.children!;
    expect(base.y - note.y - note.height).toBeCloseTo(fontSize * 0.05, 3);
    expect(stack.width).toBe(Math.max(base.width, note.width));
    expect(baseline(stack)).toBeCloseTo(baseline(base), 3);
    assertGaps(nodes, [5, 5]);
  }
  assertGaps(boxes('a\\stackrel{t}{=}_ib'), [5, 5]);
});

it('T7-B18 measures the fixed mod pads in every style and at a wrap', () => {
  const wrapped = boxes('a\\mod{n}', true, 60)[1];
  expect(wrapped.x).toBe(0);
  for (const [node, leftMu, size] of [
    [boxes('\\mod{n}')[0], 18, fontSize],
    [boxes('\\mod{n}', false)[0], 12, fontSize],
    [boxes('x_{\\mod{n}}')[0].children![1].children![0], 12, fontSize * 0.68],
    [boxes('\\frac{\\mod{n}}{y}')[0].children![0].children![0], 12, fontSize],
    [wrapped, 18, fontSize],
  ] as const) {
    const [label, body] = node.children!;
    expect(label).toMatchObject({ text: 'mod', fontStyle: 'normal' });
    expect(label.x - node.x).toBeCloseTo(leftMu * size / 18, 3);
    expect(gap(label, body)).toBeCloseTo(6 * size / 18, 3);
    expect(node.x + node.width).toBeCloseTo(body.x + body.width, 3);
    expect(baseline(label)).toBeCloseTo(baseline(body), 3);
  }
  assertGaps(boxes('a\\mod{n}b'), [0, 0]);
});

const diagnostics = [
  ['\\mathrel', 'unclosed-group', 8],
  ['\\stackrel{a}', 'unclosed-group', 12],
  ['\\mod', 'unclosed-group', 4],
  ['\\operatorname*', 'unclosed-group', 14],
  ['\\operatorname*{}', 'invalid-character', 15],
  ['\\operatorname*{A2}', 'invalid-character', 16],
  ['\\mathop{x}_a_b', 'duplicate-script', 12],
  ['\\mathord{x}\\limits_i', 'missing-base', 11],
  ['\\newcommand{\\nm}{A2}\\operatorname*{\\nm}', 'invalid-character', 18],
  ['\\newcommand{\\wrap}[1]{\\operatornamewithlimits{#1}}\\wrap{A2}', 'invalid-character', 57],
  ['\\text{\\mathord{x}}', 'unsupported-command', 6],
  ['\\fcolorbox{red}{blue}{\\mod{n}}', 'unsupported-command', 22],
  ['a,b', 'invalid-character', 1],
  ['1\\mathord{,}2', 'invalid-character', 10],
  ['a\\mathbin{+},b', 'invalid-character', 12],
  ['{\\mod}', 'unclosed-group', 5],
  ['\\mathop{x}\\limits\\nolimits_i', 'missing-base', 17],
  ['\\mathop{x}_a\\limits', 'missing-base', 12],
] as const;

it.each(diagnostics)('T7-B18 diagnoses %s at the original source position', (source, type, position) => {
  expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
});

it.each(['A2', 'A B', 'A-B', 'A=', 'A{x}', 'A\u00e9'])('T7-B18 rejects name %s in both aliases', (name) => {
  for (const command of ['operatorname*', 'operatornamewithlimits']) {
    expect(parseLatex('\\' + command + '{' + name + '}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: command.length + 3 }],
    });
  }
});

const textContexts = [
  ...textFontCommands.map((word) => '\\' + word + '{'),
  '\\colorbox{red}{',
  '\\fcolorbox{red}{blue}{',
];

describe.each(samples)('T7-B18 %s mode and macro restrictions', (command) => {
  const args = command === 'stackrel' ? '{x}{y}' : '{x}';
  it.each(textContexts)('rejects %s in import and paste with original offsets', (prefix) => {
    const source = '\\' + command + args;
    const session = createKernelSession();
    session.loadLatex(prefix + 'x}');
    const slot = getChildRows(session.getDoc().root.children[0])[0].row;
    session.setCaret(slot.id, 1);
    const selection = session.getSelection();
    expect(session.loadLatex(prefix + source + '}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length }],
    });
    expect(session.pasteLatex(' ' + source)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 1 }],
    });
    expect(session.getSelection()).toEqual(selection);
    expect(session.save()).toEqual({ ok: true, latex: prefix + 'x}' });
    expect(session.canUndo()).toBe(false);
  });

  it('uses the existing macro definition before the built-in', () => {
    const isStar = command === 'operatorname*';
    const name = '\\' + (isStar ? 'operatorname' : command);
    const source = '\\newcommand{' + name + '}[' + (command === 'stackrel' ? 2 : 1) + ']{X}'
      + name + (isStar ? '*' : '') + args;
    expect(serializeFormulaDoc(parse(source))).toBe(isStar ? 'X{x}' : 'X');
  });
});

it('T7-B18 handles commands and names produced by macros', () => {
  expect(serializeFormulaDoc(parse('\\newcommand{\\nm}{Foo}\\operatorname*{\\nm}_i')))
    .toBe('\\operatorname*{Foo}_{i}');
  expect(serializeFormulaDoc(parse('\\newcommand{\\wrap}[1]{\\mathrel{#1}}\\wrap{=}')))
    .toBe('\\mathrel{=}');
  const missing = '\\newcommand{\\late}{\\mod}\\late';
  expect(parseLatex(missing)).toMatchObject({
    ok: false, diagnostics: [{ type: 'unclosed-group', position: missing.length }],
  });
});
