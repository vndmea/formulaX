import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaLayoutBox } from '../src/layout/types';

const commands = [
  ['dddot', true, 0.41, 0.12, 0.05],
  ['ddddot', true, 0.57, 0.12, 0.05],
  ['widecheck', true, 0, 0.24, 0.05],
  ['utilde', false, 0, 0.26, 0.12],
  ['underbar', false, 0, 0.04, 0.05],
  ['overbracket', true, 1.6, 0.44, 0.10],
  ['underbracket', false, 1.6, 0.41, 0.10],
  ['overgroup', true, 0.888, 0.342, 0.05],
  ['undergroup', false, 0.888, 0.342, 0.05],
  ['overlinesegment', true, 0.888, 0.522, 0.05],
  ['underlinesegment', false, 0.888, 0.522, 0.05],
  ['overleftarrow', true, 0.888, 0.522, 0.05],
  ['overrightarrow', true, 0.888, 0.522, 0.05],
  ['overleftrightarrow', true, 0.888, 0.522, 0.05],
  ['Overrightarrow', true, 0.888, 0.56, 0.05],
  ['overleftharpoon', true, 0.888, 0.522, 0.05],
  ['overrightharpoon', true, 0.888, 0.522, 0.05],
  ['underleftarrow', false, 0.888, 0.522, 0.05],
  ['underrightarrow', false, 0.888, 0.522, 0.05],
  ['underleftrightarrow', false, 0.888, 0.522, 0.05],
] as const;

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ': ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function save(source: string) {
  return serializeFormulaDoc(parse(source));
}

const metrics = {
  measureText: (text: string, style: { fontSize: number }) => ({
    width: text.length * style.fontSize / 2,
    height: style.fontSize,
  }),
};

function flatten(box: FormulaLayoutBox): FormulaLayoutBox[] {
  return [box, ...(box.children ?? []).flatMap(flatten)];
}

function inspectDecoration(source: string, fontSize: number, readonly = false) {
  const layout = layoutFormula(parse(source), metrics, { fontSize }, readonly);
  const box = flatten(layout.root).find((item) => item.decoration);
  if (!box?.decoration || !box.children?.[0]) throw new Error('Missing decoration or body: ' + source);
  return { box, decoration: box.decoration, body: box.children[0], note: box.children[1] };
}

describe('T7-B22 modes and round-trips', () => {
  it.each(commands)('preserves %s in math, with bare, empty and nested bodies', (command) => {
    const name = '\\' + command;
    expect(save(name + ' x')).toBe(name + '{x}');
    expect(save(name + '{}')).toBe(name + '{}');
    const nested = name + (command === 'underbar' ? '{a\\underbar{b}}' : '{\\widecheck{x}}');
    expect(save(save(nested))).toBe(nested);
    const macro = '\\def\\decor#1{' + name + '#1}\\decor{x}';
    expect(save(macro)).toBe(name + '{x}');
    expect(save('a\\noexpand' + name + '{b}')).toBe('a{b}');
    expect(save('\\def' + name + '#1{#1}' + name + '{x}')).toBe('x');
    expect(save('\\def' + name + '#1{#1}\\noexpand' + name + '{x}')).toBe('{x}');
  });

  describe.each(['\\textbf{', '\\colorbox{red}{', '\\fcolorbox{red}{blue}{'])('inside %s', (prefix) => {
    it.each(commands)('permits only underbar, checking %s', (command) => {
      const source = prefix + 'a\\' + command + '{b}}';
      if (command === 'underbar') expect(save(source)).toBe(source);
      else expect(parseLatex(source)).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: prefix.length + 1 }],
      });
    });
  });

  it.each([
    ['\\overbracket{x}_i^n', '\\overbracket{x}^{n}_{i}'],
    ['\\overbracket{x}^n_i', '\\overbracket{x}^{n}_{i}'],
    ['\\underbracket{x}^n_i', '\\underbracket{x}_{i}^{n}'],
    ['\\underbracket{x}_i^n', '\\underbracket{x}_{i}^{n}'],
    ['\\overbracket{[x]}', '\\overbracket{[x]}'],
    ['\\underbracket{x}_{}', '\\underbracket{x}_{}'],
  ])('normalizes %s', (source, canonical) => {
    expect(save(source)).toBe(canonical);
    expect(save(canonical)).toBe(canonical);
    expect(mathClassOfNode(parse(canonical).root.children[0])).toBe('inner');
  });

  it('moves a typed same-side script to the bracket note and preserves an existing opposite script', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\overbracket{x}_{i}').ok).toBe(true);
    session.setCaret(session.getDoc().root.id, 1);
    expect(session.insertStructure({ type: 'scripts', role: 'sup' })).toBe(true);
    expect(session.insertText('n')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\overbracket{x}^{n}_{i}' });
  });

  it.each([
    '{\\overbracket{x}}^{n}',
    '{\\underbracket{x}_{i}}_{j}',
  ])('keeps the separate script of a grouped bracket in %s', (source) => {
    expect(save(source)).toBe(source);
    const node = parse(source).root.children[0];
    expect(node.type).toBe('scripts');
    expect(parse(save(source)).root.children[0].type).toBe('scripts');
  });

  it('normalizes text inside a color box and keeps nested text control syntax', () => {
    const source = '\\colorbox{red}{a  \\underbar{ \\texttt{B  C}  \\&} d}';
    expect(save(save(source))).toBe('\\colorbox{red}{a \\underbar{\\texttt{B C} \\&} d}');
    expect(save('\\underbar \\&')).toBe('\\underbar{\\&}');
  });
});

describe('T7-B22 decoration metrics', () => {
  it.each(commands)('sizes and centers the %s mark', (command, above, minimum, height, gap) => {
    for (const bodyLatex of ['x', command === 'underbar' ? 'AB CD' : 'x+y+z']) {
      const { box, decoration, body } = inspectDecoration('\\' + command + '{' + bodyLatex + '}', 56);
      const dots = command === 'dddot' || command === 'ddddot';
      expect(decoration.width / 56).toBeCloseTo(dots ? minimum : Math.max(minimum, body.width / 56), 5);
      const wideHeight = command === 'utilde' || command === 'widecheck' ? 0.30 : height;
      expect(decoration.height / 56).toBeCloseTo(bodyLatex === 'x' ? height : wideHeight, 5);
      expect(box.x + decoration.x + decoration.width / 2).toBeCloseTo(body.x + body.width / 2, 6);
      const decorationTop = box.y + decoration.y;
      const actualGap = above ? body.y - decorationTop - decoration.height : decorationTop - body.y - body.height;
      expect(actualGap / 56).toBeCloseTo(gap, 5);
    }
  });

  it.each(commands)('inherits each style and protects %s before measuring', (command) => {
    const input = '\\' + command + '{x}';
    for (const [style, factor] of [['displaystyle', 1], ['textstyle', 1], ['scriptstyle', 0.7], ['scriptscriptstyle', 0.5]] as const) {
      expect(inspectDecoration('\\' + style + input, 56).decoration.fontSize).toBeCloseTo(56 * factor, 5);
    }
    for (const [requested, expected] of [[Number.MIN_VALUE, 1 / 1024], [Number.MAX_VALUE, 2 ** 20], [Infinity, 32], [NaN, 32], [0, 32]]) {
      const { box, decoration } = inspectDecoration(input, requested);
      expect(decoration.fontSize).toBe(expected);
      expect(flatten(box).every((item) => [item.x, item.y, item.width, item.height].every(Number.isFinite))).toBe(true);
      expect(JSON.stringify(decoration)).not.toMatch(/Infinity|NaN|null/);
    }
  });

  it.each(['widecheck', 'utilde', 'underbar'])('omits zero-width readonly ink for %s', (command) => {
    const source = '\\' + command + '{}';
    expect(inspectDecoration(source, 56, true).decoration.shapes).toHaveLength(0);
    expect(inspectDecoration(source, 56).decoration.shapes).not.toHaveLength(0);
  });

  it('keeps a wider note independent of the bracket width', () => {
    const { box, decoration, body, note } = inspectDecoration('\\scriptstyle\\overbracket{x}^{abcdefghi}', 56);
    expect(note!.width).toBeGreaterThan(decoration.width);
    expect(box.width).toBe(note!.width);
    expect(note!.children![0].fontSize).toBe(28);
    expect(box.y + decoration.y - note!.y - note!.height).toBeCloseTo(0.20 * decoration.fontSize, 6);
    expect(body.x + body.width / 2).toBeCloseTo(note!.x + note!.width / 2, 6);
  });

  it.each(['x', 'abcdefghi'])('keeps bracket edges, line caps and arrow heads fixed for %s', (base) => {
    const font = 56;
    const shape = (command: string) => inspectDecoration('\\' + command + '{' + base + '}', font).decoration;
    for (const command of ['overbracket', 'underbracket', 'overlinesegment', 'underlinesegment']) {
      const { width, shapes } = shape(command);
      const isBracket = command.endsWith('bracket');
      for (const [index, edge] of shapes.slice(1).entries()) {
        if (edge.kind !== 'rect') throw new Error('Expected a rectangle');
        const edgeWidth = isBracket ? 0.12 : 0.04;
        expect(edge.width / font).toBeCloseTo(edgeWidth, 5);
        expect(edge.height / font).toBeCloseTo(isBracket ? 0.41 : 0.334, 5);
        expect(edge.x / font).toBeCloseTo(index === 0 ? 0 : width / font - edgeWidth, 5);
      }
      expect(shapes).toHaveLength(3);
    }
    for (const [command, right, double, harpoon] of [
      ['overleftarrow', false, false, false], ['overrightarrow', true, false, false],
      ['overleftharpoon', false, false, true], ['overrightharpoon', true, false, true],
      ['Overrightarrow', true, true, false],
    ] as const) {
      const { width, shapes } = shape(command);
      const path = shapes[0];
      if (path.kind !== 'path') throw new Error('Expected a path');
      const points = (path.path.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? []).map((n) => Number(n) / font);
      const tip = points[2];
      const outsideX = harpoon ? points[4] : double ? points[0] : points[4];
      const outsideY = harpoon ? points[5] : double ? points[1] : points[5];
      expect(path.strokeWidth / font).toBeCloseTo(0.04, 5);
      expect(tip).toBeCloseTo(right ? width / font - 0.02 : 0.02, 5);
      expect(Math.abs(tip - outsideX)).toBeCloseTo(double ? 0.265 : 0.25, 5);
      expect(points[3] - outsideY).toBeCloseTo(double ? 0.255 : 0.24, 5);
      if (double) expect(Math.abs(points[7] - points[11])).toBeCloseTo(0.22, 5);
      if (harpoon) expect(points).toHaveLength(6);
    }
    for (const [command, count] of [['dddot', 3], ['ddddot', 4]] as const) {
      const { shapes } = shape(command);
      expect(shapes).toHaveLength(count);
      for (const [index, dot] of shapes.entries()) {
        if (dot.kind !== 'circle') throw new Error('Expected a circle');
        expect(dot.radius / font).toBeCloseTo(0.045, 5);
        expect(dot.cy / font).toBeCloseTo(0.06, 5);
        expect(dot.cx / font).toBeCloseTo(0.045 + index * 0.16, 5);
      }
    }
  });
});

const diagnostics = [
  ["\\text{a\\dddot{x}}", 'unsupported-command', 7],
  ["\\colorbox{red}{a\\widecheck{x}}", 'unsupported-command', 16],
  ["\\fcolorbox{red}{blue}{a\\underleftarrow{x}}", 'unsupported-command', 23],
  ["\\underbar{\\alpha}", 'unsupported-command', 10],
  ["\\underbar{\\widehat{x}}", 'unsupported-command', 10],
  ["\\underbar{A#B}", 'invalid-character', 11],
  ["\\overbracket[0.06em]{x}", 'invalid-character', 12],
  ["a\\underbracket [0.06em][0.2em]{x}", 'invalid-character', 15],
  ["\\overbracket{x}^a^b", 'duplicate-script', 17],
  ["\\underbracket{x}_i_j", 'duplicate-script', 18],
  ["\\overbracket{x}^a_i_j", 'duplicate-script', 19],
  ["a\\widecheck", 'unclosed-group', 11],
  ["\\overleftrightarrow{x", 'unclosed-group', 21],
  ["\\underbar{A", 'unclosed-group', 11],
  ["\\overbracket{x}^", 'unclosed-group', 16],
  ["\\def\\a{\\overbracket[.1em]{x}}\\a", 'invalid-character', 19],
  ["\\def\\a#1{\\underbar{#1}}\\a{\\alpha}", 'unsupported-command', 26],
  ["\\def\\a#1{\\overbracket#1}\\a{[}", 'invalid-character', 27],
  ["\\def\\a{\\utilde}\\a", 'unclosed-group', 17],
  ["\\underbar\\textbf{A}", 'invalid-character', 9],
  ["\\underbar{x+y+z}", 'invalid-character', 11],
] as const;

it.each(diagnostics)('rejects %s at its original input position', (source, type, position) => {
  expect(parseLatex(source)).toMatchObject({ ok: false, diagnostics: [{ type, position }] });
});
