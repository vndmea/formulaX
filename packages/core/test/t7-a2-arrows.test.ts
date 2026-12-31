import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';

const arrows = [
  ['xhookleftarrow', 1.08, 0.522], ['xhookrightarrow', 1.08, 0.522],
  ['xLeftarrow', 1.526, 0.560], ['xleftarrow', 1.469, 0.522],
  ['xleftharpoondown', 0.888, 0.522], ['xleftharpoonup', 0.888, 0.522],
  ['xLeftrightarrow', 1.75, 0.560], ['xleftrightarrow', 1.75, 0.522],
  ['xleftrightharpoons', 1.75, 0.716], ['xlongequal', 0.888, 0.334],
  ['xmapsto', 1.5, 0.522], ['xRightarrow', 1.526, 0.560], ['xrightarrow', 1.469, 0.522],
  ['xrightharpoondown', 0.888, 0.522], ['xrightharpoonup', 0.888, 0.522],
  ['xrightleftharpoons', 1.75, 0.716], ['xtofrom', 1.75, 0.528],
] as const;
const F = 56;
const metrics = { measureText: (_: string, { fontSize }: { fontSize: number }) => ({ width: fontSize / 2, height: fontSize }) };

function parse(source: string) {
  const parsed = parseLatex(source);
  if (!parsed.ok) throw new Error(source + ' ' + JSON.stringify(parsed.diagnostics));
  return parsed.doc;
}

function boxes(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize: F }).root.children!;
}

describe.each(arrows)('%s', (command, minWidth, height) => {
  const word = '\\' + command;

  it('preserves named labels, nested groups, scripts and explicit empty slots', () => {
    const cases = [
      [word + ' x', word + '{x}'],
      [word + '[a[b]c]{\\frac{x}{y}}^j_i', word + '[a[b]c]{\\frac{x}{y}}_{i}^{j}'],
      [word + '[{a]b}]{x}', word + '[{a]b}]{x}'],
      [word + '[]{a}', word + '[]{a}'],
      [word + '{}', word + '{}'],
    ];
    for (const [input, output] of cases) {
      expect(serializeFormulaDoc(parse(input))).toBe(output);
      expect(serializeFormulaDoc(parse(output))).toBe(output);
    }
    const session = createKernelSession();
    expect(session.loadLatex(word + '[]{}').ok).toBe(true);
    expect(session.save()).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it('extends either label without stretching the arrow body vertically', () => {
    const [empty] = boxes(word + '{}');
    expect(empty.width).toBeCloseTo(F * minWidth, 7);
    const [a, arrow, b] = boxes('a' + word + '[b]{c}d');
    const [above, below] = arrow.children!;
    expect(below.y - above.y - above.height).toBeCloseTo(F * (height + 2 / 9), 7);
    expect((below.y + above.y + above.height) / 2).toBeCloseTo(a.y + a.height / 2 - F * 0.25, 7);
    expect(arrow.x - a.x - a.width).toBeCloseTo(F * 5 / 18, 7);
    expect(b.x - arrow.x - arrow.width).toBeCloseTo(F * 5 / 18, 7);
    expect(arrow.marks![0].strokeWidth).toBeCloseTo(F * .04, 7);
    for (const input of ['[b]{abcdefgh}', '[abcdefgh]{c}']) {
      const [wide] = boxes(word + input);
      expect(wide.width).toBeCloseTo(F * .68 * (8 / 2 + 1), 7);
      expect(wide.marks![0].path).not.toMatch(/NaN|Infinity/);
    }
  });
});
