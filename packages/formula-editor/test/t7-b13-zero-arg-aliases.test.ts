import { describe, expect, it } from 'vitest';
import { createKernelSession } from '../src/index';
import { expandLatex } from '../src/kernel/latex/gullet';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import type { FormulaMetrics } from '../src/layout/types';
import { t7b13Aliases } from './t7-b13-zero-arg-aliases.cases';

const fontSize = 32;
const metrics: FormulaMetrics = {
  measureText: (text, style) => ({ width: text.length * style.fontSize / 2, height: style.fontSize }),
};

function load(source: string) {
  const session = createKernelSession();
  expect(session.loadLatex(source), source).toEqual({ ok: true });
  return session;
}

function withoutIds(value: unknown) {
  return JSON.parse(JSON.stringify(value, (key, entry) =>
    key === 'id' || key === 'nodeId' || key === 'rowId' ? undefined : entry));
}

function expectEquivalent(source: string, canonical: string) {
  const alias = load(source);
  const target = load(canonical);
  expect(alias.save()).toEqual(target.save());
  expect(withoutIds(alias.getDoc())).toEqual(withoutIds(target.getDoc()));
  const aliasLayout = layoutFormula(alias.getDoc(), metrics, { fontSize });
  const targetLayout = layoutFormula(target.getDoc(), metrics, { fontSize });
  expect(withoutIds(aliasLayout.root)).toEqual(withoutIds(targetLayout.root));
  return alias;
}

describe('T7-B13 zero-argument aliases', () => {
  it.each(t7b13Aliases)('normalizes \\%s to \\%s with the same tree and spacing', (name, target, glyph, mathClass) => {
    const alias = '\\' + name;
    const canonical = '\\' + target;
    expect(load(alias).save()).toEqual({ ok: true, latex: canonical });
    const source = 'a' + alias + ' b';
    const expected = 'a' + canonical + ' b';
    const session = expectEquivalent(source, expected);
    expect(session.save()).toEqual({ ok: true, latex: expected });
    const nodes = session.getDoc().root.children;
    expect(nodes).toHaveLength(3);
    expect(mathClassOfNode(nodes[1])).toBe(mathClass);
    expect(layoutFormula(session.getDoc(), metrics, { fontSize }).root.children?.[1].text).toBe(glyph);
    expect(load(expected).save()).toEqual({ ok: true, latex: expected });

    const expanded = expandLatex(source);
    expect(expanded).toMatchObject({ ok: true, text: expected });
    if (!expanded.ok) throw new Error('Could not expand ' + source);
    expect(expanded.posMap).toHaveLength(expanded.text.length);
    expect(expanded.posMap[1]).toBe(1);
    expect(expanded.posMap.every((pos) => Number.isInteger(pos) && pos >= 0 && pos <= source.length)).toBe(true);
    expect(expanded.posMap.at(-1)).toBe(source.length - 1);

    expectEquivalent('\\def\\zz{' + alias + '}a\\zz b', expected);
  });

  it.each([
    ['\\left\\Darr x\\right\\Uarr', '\\left\\Downarrow x\\right\\Uparrow'],
    ['\\big\\dArr', '\\big\\Downarrow'],
    ['\\left(x\\middle\\uArr y\\right)', '\\left(x\\middle\\Uparrow y\\right)'],
    ['\\left(\\middle\\uArr\\right)', '\\left(\\middle\\Uparrow\\right)'],
  ])('keeps the canonical delimiter layout and save form for %s', (source, target) => {
    expectEquivalent(source, target);
  });

  it.each([
    ['\\def\\supe{=}', '='],
    ['\\renewcommand{\\supe}{\\in}', '\\in'],
    ['\\let\\supe=\\subseteq', '\\subseteq'],
  ])('restores the builtin after local %s', (definition, replacement) => {
    const source = 'a{' + definition + '\\supe b}\\supe c';
    const target = 'a{' + replacement + ' b}\\supseteq c';
    expectEquivalent(source, target);
  });
});
