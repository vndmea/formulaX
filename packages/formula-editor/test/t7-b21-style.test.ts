import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { getChildRows } from '../src/kernel/nodes';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaLayoutBox, FormulaLayoutOptions, FormulaMetrics } from '../src/layout/types';

const latex = String.raw;
const fontSize = 56;
const metrics: FormulaMetrics = {
  measureText: (value, style) => ({ width: style.fontSize * value.length / 2, height: style.fontSize }),
};

const declarations = ['displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle'] as const;
const sizeRates = [
  ['tiny', 0.5, 0.5, 0.5],
  ['sixptsize', 0.6, 0.5, 0.5],
  ['scriptsize', 0.7, 0.5, 0.5],
  ['footnotesize', 0.8, 0.6, 0.5],
  ['small', 0.9, 0.6, 0.5],
  ['normalsize', 1, 0.7, 0.5],
  ['large', 1.2, 0.8, 0.6],
  ['Large', 1.44, 1, 0.7],
  ['LARGE', 1.728, 1.2, 1],
  ['huge', 2.074, 1.44, 1.2],
  ['Huge', 2.488, 2.074, 1.728],
] as const;
const fontCommands = [
  'text', 'textnormal', 'textrm', 'textbf', 'textit', 'textsf', 'texttt', 'textmd', 'textup',
] as const;
const added = [...declarations, ...sizeRates.map(([name]) => name), 'textmd', 'textup'];

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function saved(source: string) {
  return serializeFormulaDoc(parse(source));
}

function layout(source: string, options: FormulaLayoutOptions = {}) {
  return layoutFormula(parse(source), metrics, { fontSize, ...options });
}

function flatten(box: FormulaLayoutBox): FormulaLayoutBox[] {
  return [box, ...(box.children ?? []).flatMap(flatten)];
}

function findGlyph(root: FormulaLayoutBox, text: string): FormulaLayoutBox {
  const box = flatten(root).find((candidate) => candidate.text === text);
  if (!box) throw new Error('Missing glyph: ' + text);
  return box;
}

function expectSizes(source: string, sizes: Record<string, number>, options?: FormulaLayoutOptions) {
  const { root } = layout(source, options);
  for (const [text, size] of Object.entries(sizes)) {
    expect(findGlyph(root, text).fontSize, source + ' ' + text).toBeCloseTo(size, 8);
  }
}

function gap(left: FormulaLayoutBox, right: FormulaLayoutBox) {
  return right.x - left.x - left.width;
}

const coverage = [
  latex`\displaystyle\sum_0^n`,
  latex`\footnotesize footnotesize`,
  latex`\huge huge`,
  latex`\Huge Huge`,
  latex`\large large`,
  latex`\Large Large`,
  latex`\LARGE LARGE`,
  latex`\normalsize normalsize`,
  latex`\scriptscriptstyle \frac{c}{d}`,
  latex`\scriptsize scriptsize`,
  latex`\frac{a}{b} + {\scriptstyle \frac{c}{d}}`,
  latex`\sixptsize sixptsize`,
  latex`\small small`,
  latex`\textmd{AaBb123}`,
  latex`\textstyle\sum_0^n`,
  latex`\textup{AaBb123}`,
  latex`\tiny tiny`,
];

describe('T7-B21 modes and command identity', () => {
  it.each(coverage)('round-trips coverage sample %s', (source) => {
    const canonical = saved(source);
    expect(saved(canonical)).toBe(canonical);
    expect(canonical).toContain('\\');
  });

  for (const outer of fontCommands) {
    describe(outer, () => {
      it.each(added)('accepts the nested command \\%s and preserves its spelling', (command) => {
        const atom = command === 'textmd' || command === 'textup' ? '{b}c' : ' b';
        const source = '\\' + outer + '{a\\' + command + atom + '}';
        expect(saved(source)).toBe(source);
      });
    });
  }

  for (const prefix of [latex`\colorbox{red}`, latex`\fcolorbox{red}{blue}`]) {
    describe(prefix, () => {
      it.each(added)('rejects \\%s at the original source offset', (command) => {
        const atom = command === 'textmd' || command === 'textup' ? '{b}c' : ' b';
        expect(parseLatex(prefix + '{a\\' + command + atom + '}')).toMatchObject({
          ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length + 2 }],
        });
      });
    });
  }

  it.each([
    latex`a{\large b}c`, latex`a\large{b}c`, latex`a\large\small b`, latex`{\huge}`,
    latex`a\Huge`, latex`\normalsize`, latex`\text{A{\small B}C}`,
    latex`\text{A\large\space B}`, latex`\text{A\large B\small C}`,
  ])('preserves each declaration and explicit group in %s', (source) => {
    expect(saved(source)).toBe(source);
  });

  it('keeps the existing braced fraction arguments in the two upstream coverage examples', () => {
    expect(parseLatex(latex`\scriptscriptstyle \frac cd`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 25 }],
    });
    expect(parseLatex(latex`\frac ab + {\scriptstyle \frac cd}`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 6 }],
    });
  });
  it('retains the single scope around an infix fraction', () => {
    const canonical = latex`{a\scriptstyle b\over c}`;
    expect(saved(latex`a\scriptstyle b\over c`)).toBe(canonical);
    expect(saved(canonical)).toBe(canonical);
  });

  it('uses declaration nodes with no child slot', () => {
    const node = parse(latex`a\large b`).root.children[1];
    expect(node).toMatchObject({ type: 'declaration', command: 'large' });
    expect(getChildRows(node)).toEqual([]);
  });
});

describe('T7-B21 size, style and local geometry', () => {
  const sequences = sizeRates.flatMap(([name, root, script, scriptScript]) =>
    declarations.flatMap((style, index) => [
      { source: '\\' + name + '\\' + style + ' x', ratio: index === 2 ? script : index === 3 ? scriptScript : root },
      { source: '\\' + style + '\\' + name + ' x', ratio: root },
    ]));

  it.each(sequences)('measures $source at $ratio of root font size', ({ source, ratio }) => {
    expectSizes(source, { x: fontSize * ratio });
  });

  it('applies size order and no-op changes in tight styles', () => {
    expectSizes(latex`\Huge x^{y^z}`, { x: 2.488 * fontSize, y: 2.074 * fontSize, z: 1.728 * fontSize });
    expectSizes(latex`\tiny\scriptstyle a\tiny b`, { a: 0.5 * fontSize, b: 0.5 * fontSize });
    expectSizes(latex`\large\small x`, { x: 0.9 * 32 }, { fontSize: 32 });
  });

  it.each([
    { source: latex`a{\large b}c`, ratios: [1, 1.2, 1] },
    { source: latex`\large{a}bc`, ratios: [1.2, 1.2, 1.2] },
    { source: latex`\text{a{\small b}c}`, ratios: [1, 0.9, 1] },
    { source: latex`\left(a\large b\middle|c\right)d`, ratios: [1, 1.2, 1.2] },
    { source: latex`\displaystyle\frac{\large a}{b}c`, ratios: [1.2, 1, 1] },
    { source: latex`\begin{matrix}\Large a&b\\c&d\end{matrix}`, ratios: [1.44, 1, 1] },
    { source: latex`\large a^{\tiny b}c`, ratios: [1.2, 0.5, 1.2] },
    { source: latex`a\Large b\\c`, ratios: [1, 1.44, 1.44] },
  ])('scopes declarations in $source', ({ source, ratios }) => {
    const [a, b, c] = ratios;
    expectSizes(source, { a: a * fontSize, b: b * fontSize, c: c * fontSize });
  });

  it('1/1024–2^20 px clamps keep all box coordinates, dimensions and font sizes finite', () => {
    for (const [requested, expected] of [
      [Number.MAX_VALUE, 2 ** 20],
      [Number.MIN_VALUE, 2.488 / 1024],
      [Infinity, 32 * 2.488],
      [NaN, 32 * 2.488],
      [0, 32 * 2.488],
      [-2, 32 * 2.488],
    ]) {
      const { root } = layout(latex`\Huge a\kern{-1em}b^{c}`, { fontSize: requested });
      expect(findGlyph(root, 'a').fontSize).toBeCloseTo(expected, 8);
      for (const box of flatten(root)) {
        expect([box.x, box.y, box.width, box.height, box.fontSize ?? 1].every(Number.isFinite)).toBe(true);
      }
    }
  });

  it.each([
    ['displaystyle', 1], ['textstyle', 0.7], ['scriptstyle', 0.5], ['scriptscriptstyle', 0.5],
  ] as const)('uses the next math level for a fraction in \\%s', (style, scale) => {
    const source = '\\' + style + '\\frac{a}{b}';
    expectSizes(source, { a: fontSize * scale, b: fontSize * scale });
  });

  it.each([
    [latex`\scriptstyle\dfrac{a}{b}`, 1],
    [latex`\scriptstyle\dbinom{a}{b}`, 1],
    [latex`\scriptstyle\cfrac{a}{b}`, 1],
    [latex`\displaystyle\tfrac{a}{b}`, 0.7],
    [latex`\displaystyle\tbinom{a}{b}`, 0.7],
    [latex`\scriptstyle\genfrac{}{}{0pt}{0}{a}{b}`, 1],
    [latex`\scriptstyle\genfrac{}{}{0pt}{1}{a}{b}`, 0.7],
    [latex`\displaystyle\genfrac{}{}{0pt}{2}{a}{b}`, 0.5],
    [latex`\displaystyle\genfrac{}{}{0pt}{3}{a}{b}`, 0.5],
  ] as const)('applies the local fraction style in %s', (source, ratio) => {
    expectSizes(source, { a: ratio * fontSize, b: ratio * fontSize });
  });

  it('retains explicit math spacing and evaluates automatic glue using the next effective atom', () => {
    const regular = layout(latex`a=b+c=d`).root;
    const scaled = layout(latex`a=\scriptstyle b+c=d`).root;
    const bRegular = findGlyph(regular, 'b');
    const bScript = findGlyph(scaled, 'b');
    const cRegular = findGlyph(regular, 'c');
    const cScript = findGlyph(scaled, 'c');
    expect(gap(findGlyph(scaled, '='), bScript)).toBeCloseTo(0.7 * gap(findGlyph(regular, '='), bRegular), 8);
    expect(gap(findGlyph(scaled, '+'), cScript)).toBeLessThan(gap(findGlyph(regular, '+'), cRegular));
    const { root } = layout(latex`a\scriptstyle\kern{1pt}b\kern{1em}c`);
    const advances = root.children!.filter((box) => box.kind === 'spacing').map((box) => box.width);
    expect(advances[0]).toBeCloseTo(fontSize * 0.1, 8);
    expect(advances[1]).toBeCloseTo(fontSize * 0.7, 8);
  });

  it('leaves binary demotion unaffected by declaration nodes', () => {
    const { root } = layout(latex`a\mathbin{+}\textstyle=b`);
    const wrapper = root.children!.find((box) => box.kind === 'mathClass')!;
    const relation = findGlyph(root, '=');
    expect(gap(findGlyph(root, 'a'), wrapper)).toBeCloseTo(0, 8);
    expect(gap(wrapper, relation)).toBeCloseTo(fontSize * 5 / 18, 8);
  });

  it.each([
    [latex`\displaystyle\sum_i^n`, true],
    [latex`\textstyle\sum_i^n`, false],
    [latex`\scriptstyle\sum_i^n`, false],
    [latex`\scriptscriptstyle\sum_i^n`, false],
    [latex`\displaystyle\sum\nolimits_i^n`, false],
    [latex`\scriptscriptstyle\sum\limits_i^n`, true],
    [latex`\displaystyle\operatorname*{max}_i^n`, true],
    [latex`\textstyle\operatornamewithlimits{max}_i^n`, false],
    [latex`\displaystyle\int_i^n`, false],
  ] as const)('honors the limit mode of %s', (source, stacked) => {
    for (const displayMode of [true, false]) {
      const { root } = layout(source, { displayMode });
      const operator = root.children!.find((child) => ['operator', 'customOperator'].includes(child.kind))!;
      const [body] = operator.children!;
      const sub = findGlyph(operator, 'i');
      const sup = findGlyph(operator, 'n');
      if (stacked) {
        expect(sub.x + sub.width / 2).toBeCloseTo(body.x + body.width / 2, 8);
        expect(sup.x + sup.width / 2).toBeCloseTo(body.x + body.width / 2, 8);
        expect(sup.y + sup.height).toBeLessThan(body.y);
        expect(body.y + body.height).toBeLessThan(sub.y);
      } else {
        expect(sub.x).toBeGreaterThan(body.x + body.width);
        expect(sup.x).toBeGreaterThan(body.x + body.width);
      }
    }
  });

  it.each([
    ['displaystyle', 18, 1], ['textstyle', 12, 1], ['scriptstyle', 6, 0.7], ['scriptscriptstyle', 6, 0.5],
  ] as const)('uses %s for mod spacing', (style, mu, ratio) => {
    const { root } = layout('\\' + style + '\\mod{x}');
    const box = root.children!.find((child) => child.kind === 'mod')!;
    expect(findGlyph(box, 'mod').x - box.x).toBeCloseTo(fontSize * ratio * mu / 18, 8);
  });
});

describe('T7-B21 text inheritance', () => {
  it('resets only the intended property and restores the following glyph', () => {
    const { root } = layout(latex`\textsf{\textbf{\textit{A\textmd{B}\textup{C}D}}}`);
    const styles = [
      ['A', 700, 'italic'], ['B', 400, 'italic'], ['C', 700, 'normal'], ['D', 700, 'italic'],
    ] as const;
    for (const [text, weight, style] of styles) {
      expect(findGlyph(root, text)).toMatchObject({
        fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: weight, fontStyle: style,
      });
    }
  });

  it('retains the mono family when restoring normal weight', () => {
    const { root } = layout(latex`\texttt{\textbf{A\textmd{B}C}}`);
    for (const [text, weight] of [['A', 700], ['B', 400], ['C', 700]] as const) {
      expect(findGlyph(root, text)).toMatchObject({ fontFamily: 'Consolas, Menlo, monospace', fontWeight: weight });
    }
  });
});

describe('T7-B21 macro and edit boundaries', () => {
  it.each(added)('supports shadowing and noexpand for \\%s', (command) => {
    expect(saved('\\def\\' + command + '{Q}\\' + command + ' x')).toBe('Qx');
    const guarded = '\\noexpand\\' + command + ' x';
    expect(saved(guarded)).toBe(declarations.some((style) => style === command) ? '\\' + command + ' x' : 'x');
  });

  it('preserves a declaration introduced by a macro at its position', () => {
    expect(saved(latex`\def\x{\large}a\x b`)).toBe(latex`a\large b`);
  });

  it.each([
    [latex`\textmd x`, 'unclosed-group', 8],
    [latex`a\textup`, 'unclosed-group', 8],
    [latex`a\textup{b`, 'unclosed-group', 10],
    [latex`\textbf{a\textmd}`, 'unclosed-group', 16],
    [latex`\def\x{\textup}a\x`, 'unclosed-group', 18],
    [latex`\def\x#1{\textup{#1}}a\x{+}`, 'invalid-character', 25],
    [latex`\textup{a+}`, 'invalid-character', 9],
    [latex`\textmd{a\colorbox{red}{b}}`, 'unsupported-command', 9],
    [latex`\colorbox{red}{\large x}`, 'unsupported-command', 15],
    [latex`\fcolorbox{red}{blue}{x\scriptstyle y}`, 'unsupported-command', 23],
    [latex`\colorbox{red}{\textup{x}}`, 'unsupported-command', 15],
    [latex`\def\x{\large}\colorbox{red}{\x b}`, 'unsupported-command', 29],
    [latex`a^\large b`, 'invalid-character', 2],
    [latex`\frac\displaystyle ab`, 'invalid-character', 5],
    [latex`a\large^b`, 'missing-base', 7],
    [latex`\largeX`, 'unsupported-command', 0],
    [latex`\displaystyle a,b`, 'invalid-character', 15],
    [latex`a\Large b}`, 'unexpected-close', 9],
  ] as const)('keeps the source diagnostic for %s', (source, type, position) => {
    expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
  });

  it('preserves identity, selection and both history directions after failed load and text paste', () => {
    const session = createKernelSession();
    const base = latex`\text{ab}`;
    const inserted = latex`\textmd{C}`;
    expect(session.loadLatex(base)).toEqual({ ok: true });
    const [{ row }] = getChildRows(session.getDoc().root.children[0]);
    session.setCaret(row.id, 2);
    expect(session.pasteLatex(inserted)).toEqual({ ok: true });
    expect(session.pasteLatex(latex`\small D`)).toEqual({ ok: true });
    expect(session.undo()).toBe(true);
    session.setRange({ rowId: row.id, offset: 1 }, { rowId: row.id, offset: 3 });
    const before = session.getDoc();
    const selection = session.getSelection();

    expect(session.pasteLatex(latex`\textup x`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: 8 }],
    });
    expect(session.pasteLatex(latex`\frac{1}{2}`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 0 }],
    });
    expect(session.loadLatex(latex`\textup{a+}`).ok).toBe(false);
    expect(session.getDoc()).toBe(before);
    expect(session.getSelection()).toEqual(selection);
    expect(session.canUndo()).toBe(true);
    expect(session.canRedo()).toBe(true);
    expect(session.redo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: latex`\text{ab\textmd{C}\small D}` });
    expect(session.undo()).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: base });
  });
});
