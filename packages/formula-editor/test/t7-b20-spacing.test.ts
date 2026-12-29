import { expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { getChildRows } from '../src/kernel/nodes';
import { textFontCommands } from './t7-b15-text-letters.cases';

const latex = String.raw;
const commands = [
  [' ', '\\ ', 0.25, true],
  ['>', latex`\>`, 4 / 18, false],
  ['space', latex`\space`, 0.25, true],
  ['nobreakspace', latex`\nobreakspace`, 0.25, true],
  ['negmedspace', latex`\negmedspace`, -4 / 18, true],
  ['negthickspace', latex`\negthickspace`, -5 / 18, true],
  ['kern', latex`\kern{1em}`, 1, true],
  ['mkern', latex`\mkern{18mu}`, 1, false],
  ['mskip', latex`\mskip{18mu}`, 1, false],
  ['hskip', latex`\hskip{1em}`, 1, true],
  ['hspace', latex`\hspace{1em}`, 1, true],
] as const;

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ' ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function saved(source: string) {
  return serializeFormulaDoc(parse(source));
}

const metrics = {
  measureText: (text: string, { fontSize }: { fontSize: number }) => ({
    width: fontSize * (text === ' ' ? 0.3 : text.length / 2), height: fontSize,
  }),
};
function layout(source: string, maxWidth?: number, fontSize = 32) {
  return layoutFormula(parse(source), metrics, { fontSize, maxWidth });
}

for (const [command, token, em, textAllowed] of commands) {
  const suffix = token.match(/[a-z]$/) ? ' b' : 'b';
  const body = 'a' + token + suffix;
  it('preserves math spacing identity and width for ' + token, () => {
    expect(saved(body)).toBe(body);
    expect(saved(saved(body))).toBe(body);
    expect(parse(body).root.children[1]).toMatchObject({ type: 'spacing', command });
    expect(layout(body).root.children![1].width).toBeCloseTo(em * 32, 9);
  });

  for (const text of textFontCommands) {
    it('applies text mode ' + text + ' to ' + token, () => {
      const source = '\\' + text + '{' + body + '}';
      if (!textAllowed) {
        expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type: 'unsupported-command', position: text.length + 3 }] });
        return;
      }
      expect(saved(source)).toBe(source);
      expect(saved(saved(source))).toBe(source);
      const width = command === ' ' || command === 'space' || command === 'nobreakspace' ? 0.3
        : command === 'negmedspace' ? -0.2222 : command === 'negthickspace' ? -0.277 : em;
      expect(layout(source).root.children![0].children![0].children![1].width).toBeCloseTo(width * 32, 9);
    });
  }

  for (const prefix of [latex`\colorbox{red}`, latex`\fcolorbox{red}{blue}`]) {
    it('preserves the color box literal boundary for ' + prefix + token, () => {
      expect(parseLatex(prefix + '{' + body + '}'))
        .toMatchObject({ ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length + 2 }] });
    });
  }
}

const units = [
  ['pt', 0.1], ['mm', 7227 / 25400], ['cm', 7227 / 2540], ['in', 7.227], ['bp', 0.100375],
  ['pc', 1.2], ['dd', 1238 / 11570], ['cc', 14856 / 11570], ['nd', 685 / 6420],
  ['nc', 1370 / 1070], ['sp', 1 / 655360], ['px', 0.100375], ['em', 1], ['ex', 0.431], ['mu', 1 / 18],
] as const;

for (const [unit, coefficient] of units) {
  it('normalizes signed spacing in ' + unit, () => {
    const command = unit === 'mu' ? '\\mkern' : '\\kern';
    const source = 'a' + command + '{-1' + unit + '}b';
    expect(saved(source)).toBe(source);
    expect(layout(source).root.children![1].width).toBeCloseTo(-32 * coefficient, 9);
  });
}

it('canonicalizes bare lengths, the four primitives, empty dimensions and signed zero', () => {
  expect(saved(latex`a\kern-00.500ptb`)).toBe(latex`a\kern{-0.5pt}b`);
  expect(saved(latex`a\mkern{+018.00mu}b`)).toBe(latex`a\mkern{18mu}b`);
  expect(saved(latex`a\mskip - 0mu b`)).toBe(latex`a\mskip{0mu}b`);
  expect(saved(latex`a\hskip .5em b`)).toBe(latex`a\hskip{0.5em}b`);
  expect(saved(latex`a\kern{}b\hskip{ }c`)).toBe(latex`a\kern{0pt}b\hskip{0pt}c`);
  expect(saved(latex`s\hspace{7ex}k`)).toBe(latex`s\hspace{7ex}k`);
  expect(saved(latex`\kern1pt plus2`)).toBe(latex`\kern{1pt}plus2`);
});

it('supports the coverage-table math samples with the strict hspace spelling', () => {
  for (const source of [
    latex`a\ b`, latex`a\>\>{b}`, latex`w\hskip1em i\hskip2em d`, latex`s\hspace{7ex}k`,
    latex`I\kern-2.5pt R`, latex`a\mkern18mu b`, latex`a\mskip{10mu}b`, latex`a\negmedspace b`,
    latex`a\negthickspace b`, latex`a\nobreakspace b`, latex`a\space b`,
  ]) expect(saved(saved(source))).toBe(saved(source));
  expect(parseLatex(latex`s\hspace7ex k`)).toMatchObject({ ok: false });
});

const errors = [
  [latex`a\kern`, 'unclosed-group', 6],
  [latex`a\kern{1mu}b`, 'invalid-character', 8],
  [latex`a\mkern{1em}b`, 'invalid-character', 9],
  [latex`a\kern{1e3pt}b`, 'invalid-character', 8],
  [latex`a\hspace*{1em}b`, 'invalid-character', 8],
  [latex`a\hspace1pt`, 'unclosed-group', 8],
  [latex`a\mkern{}b`, 'invalid-character', 8],
  [latex`a\kern{1em plus 1em}b`, 'invalid-character', 11],
  [latex`a\kern1em plus 1em`, 'invalid-character', 10],
  [latex`a\kern{1025em}b`, 'invalid-character', 7],
  [latex`\text{a\mskip{1mu}b}`, 'unsupported-command', 7],
  [latex`\colorbox{red}{a\kern{1em}b}`, 'unsupported-command', 16],
  [latex`\fcolorbox{red}{blue}{a\space b}`, 'unsupported-command', 23],
  [latex`\def\xx{\kern{1zz}}a\xx b`, 'invalid-character', 15],
  [latex`\def\xx#1{\kern{#1}}a\xx{1zz}b`, 'invalid-character', 26],
] as const;
for (const [source, type, position] of errors) {
  it('reports original diagnostic for ' + source, () => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });
}

it('handles macros and noexpand without confusing spacing primitives with aliases', () => {
  expect(saved(latex`\def\xx{1pt}a\kern\xx b`)).toBe(latex`a\kern{1pt}b`);
  expect(saved(latex`\def\kern{z}\kern x`)).toBe('zx');
  expect(saved(latex`\noexpand\hspace{1em}`)).toBe('{1em}');
  expect(saved(latex`\noexpand\kern1pt`)).toBe(latex`\kern{1pt}`);
});

it('preserves explicit control space at either edge and as a copied text fragment', () => {
  const space = '\\ ';
  expect(saved(space)).toBe(space);
  expect(saved(space + 'a' + space)).toBe(space + 'a' + space);
  expect(saved(latex`\text{` + space + 'a' + space + '}')).toBe(latex`\text{` + space + 'a' + space + '}');
  const session = createKernelSession();
  expect(session.loadLatex(latex`\text{ab}`).ok).toBe(true);
  const [{ row }] = getChildRows(session.getDoc().root.children[0]);
  session.setCaret(row.id, 1);
  expect(session.pasteLatex(space)).toEqual({ ok: true });
  session.setRange({ rowId: row.id, offset: 1 }, { rowId: row.id, offset: 2 });
  expect(session.copySelection()).toEqual({ ok: true, latex: space });
});

it('bounds normalized numbers and clamps extreme signed pixel advances', () => {
  for (const amount of ['1024em', '-1024em', '10240pt', '-10240pt']) expect(parseLatex(latex`\kern{` + amount + '}').ok).toBe(true);
  for (const amount of ['18432mu', '-18432mu']) expect(parseLatex(latex`\mskip{` + amount + '}').ok).toBe(true);
  for (const amount of ['1024.0001em', '-10240.01pt', '1' + '0'.repeat(308) + 'em', '0.' + '0'.repeat(324) + '1pt']) {
    expect(parseLatex(latex`\kern{` + amount + '}')).toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 6 }] });
  }
  const huge = layout(latex`\kern{-1024em}\kern{1024em}\kern{0em}`, undefined, 1e308);
  expect(huge.root.children!.map((box) => box.width)).toEqual([-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0]);
  expect(huge.width).toBe(Number.MAX_SAFE_INTEGER);
  expect(Number.isFinite(huge.height)).toBe(true);
});

it('separates local and root units in script slots', () => {
  const source = latex`a_{b\kern{1pt}c\kern{1em}d\mkern{18mu}e}`;
  const sub = layout(source).root.children![0].children![1];
  expect(sub.children!.filter((box) => box.kind === 'spacing').map((box) => box.width)).toEqual([3.2, 21.76, 21.76]);
});

it('includes earlier ink and caret boundaries when negative glue crosses the origin', () => {
  const root = layout(latex`a\kern{-2em}b`).root;
  expect(root.children!.map((box) => [box.x, box.width])).toEqual([[48, 16], [64, -64], [0, 16]]);
  expect(root.width).toBe(64);
  expect(layout(latex`\kern{-1em}a`).width).toBe(32);
  expect(layout(latex`a\kern{-1em}`).width).toBe(32);
  const only = layout(latex`\kern{0em}`).root;
  expect(only.height).toBeGreaterThan(0);
  expect(only.children).toHaveLength(1);
  expect(layout(latex`a\!b`).root.children![1].width).toBeCloseTo(-32 / 6);
});

it('does not double automatic glue and keeps neighboring binary classification', () => {
  const starts = (source: string) => layout(source).root.children!.map((box) => box.x);
  expect(starts(latex`a\>+b`)).toEqual(starts(latex`a\:+b`));
  const plain = starts(latex`a+\kern{0pt}b`);
  expect(plain[1] - plain[0]).toBeCloseTo(16 + 64 / 9);
  expect(plain[3]).toBe(plain[2]);
  const demoted = starts(latex`a\kern{0pt}\mathbin{+}\kern{0pt}=b`);
  expect(demoted[4]).toBe(demoted[3]);
});

it('soft breaks before an unbreakable group, allows its overflow and retains explicit breaks', () => {
  expect(layout(latex`xa\nobreakspace b`, 36).lines.map(({ start, end }) => [start, end])).toEqual([[0, 1], [1, 4]]);
  expect(layout(latex`a\nobreakspace b\nobreakspace c`, 20).lines.map(({ start, end }) => [start, end])).toEqual([[0, 5]]);
  expect(layout(latex`a\nobreakspace\\b`, 20).lines.map(({ start, end }) => [start, end])).toEqual([[0, 2], [3, 4]]);
  expect(layout(latex`a\space b`, 25).lines).toHaveLength(2);
});

it('keeps selection, saved content and both history directions on failed text or color paste', () => {
  let time = 0;
  const session = createKernelSession({ now: () => (time += 1000) });
  expect(session.loadLatex(latex`\text{ab}`).ok).toBe(true);
  const [{ row }] = getChildRows(session.getDoc().root.children[0]);
  session.setCaret(row.id, 2);
  expect(session.pasteLatex(latex`\kern{-1em}`)).toEqual({ ok: true });
  expect(session.pasteLatex('z')).toEqual({ ok: true });
  expect(session.undo()).toBe(true);
  session.setRange({ rowId: row.id, offset: 1 }, { rowId: row.id, offset: 3 });
  const selection = session.getSelection();
  const save = session.save();
  expect(session.pasteLatex(latex`\kern{1mu}`)).toMatchObject({ ok: false, diagnostics: [{ position: 7 }] });
  expect(session.loadLatex(latex`\colorbox{red}{a\ b}`)).toMatchObject({ ok: false });
  expect(session.getSelection()).toEqual(selection);
  expect(session.save()).toEqual(save);
  expect(session.redo()).toBe(true);
  expect(session.save()).toEqual({ ok: true, latex: latex`\text{ab\kern{-1em}z}` });
  expect(session.undo()).toBe(true);
  expect(session.undo()).toBe(true);
  expect(session.save()).toEqual({ ok: true, latex: latex`\text{ab}` });
});
