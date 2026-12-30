import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';

const metrics = { measureText: (value: string, { fontSize }: { fontSize: number }) => ({ width: value.length * fontSize / 2, height: fontSize }) };

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.doc;
}

describe.each(['pmod', 'pod'] as const)('bracketed mod %s', (command) => {
  const word = '\\' + command;
  it('preserves command, group, macro shadowing and external scripts', () => {
    const canonical = 'a' + word + '{n}_{i}^{j}b';
    expect(serializeFormulaDoc(parse('a' + word + ' n^j_ib'))).toBe(canonical);
    expect(serializeFormulaDoc(parse(canonical))).toBe(canonical);
    expect(serializeFormulaDoc(parse('\\def\\Z{' + word + '{n}}\\Z'))).toBe(word + '{n}');
    expect(serializeFormulaDoc(parse('\\newcommand{' + word + '}{Q}' + word))).toBe('Q');
    const session = createKernelSession();
    expect(session.loadLatex(word + '{}')).toEqual({ ok: true });
    expect(session.save()).toMatchObject({ ok: false, reason: 'incomplete' });
  });

  it.each([true, false])('has fixed parentheses and mode-specific leading glue (display=%s)', (displayMode) => {
    const root = layoutFormula(parse('a' + word + '{\\frac{n}{q}}b'), metrics, { fontSize: 56, displayMode }).root;
    const [a, mod, b] = root.children!;
    const [left, ...rest] = mod.children!;
    const [body, right] = rest.slice(-2);
    expect(left.text).toBe('(');
    expect(right.text).toBe(')');
    expect(left.x - mod.x).toBeCloseTo(displayMode ? 56 : 56 * 8 / 18, 7);
    expect(right.x - body.x - body.width).toBeCloseTo(0, 7);
    expect(b.x - mod.x - mod.width).toBeCloseTo(0, 7);
    expect(mod.x - a.x - a.width).toBeCloseTo(0, 7);
    if (command === 'pmod') {
      expect(rest[0].text).toBe('mod');
      expect(body.x - rest[0].x - rest[0].width).toBeCloseTo(56 / 3, 7);
    } else {
      expect(body.x - left.x - left.width).toBeCloseTo(0, 7);
    }
    expect(left.y + left.height / 2).toBeCloseTo(right.y + right.height / 2, 7);
    const script = layoutFormula(parse('x_{a' + word + '{n}b}'), metrics, { fontSize: 56 }).root.children![0].children![1].children![1];
    expect(script.children![0].x - script.x).toBeCloseTo(56 * .68 * 8 / 18, 7);
  });
});
