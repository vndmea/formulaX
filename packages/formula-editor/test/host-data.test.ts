import { describe, expect, it } from 'vitest';
import { decodeFormulaHtml, decodeFormulaReferenceHtml, encodeFormulaHtml, formulaHtmlViewMatchers } from '../src/host/html';
import { normalizeFormulaIds, planFormulaPaste } from '../src/host/ids';

function reader(attributes: Record<string, string>) {
  return { get: (name: string) => attributes[name] };
}

describe('shared host HTML', () => {
  it('serializes the authority and plain-language fallback from the same LaTeX', () => {
    const latex = '\\text{"汉字 & < >"}';
    for (const display of ['inline', 'block'] as const) {
      const formula = { latex, display, id: 'eq-2', numbered: false };
      const html = encodeFormulaHtml(formula);
      expect(html.tag).toBe(display === 'inline' ? 'span' : 'div');
      expect(html.text).toBe(latex);
      expect(decodeFormulaHtml(html.tag, reader(html.attributes))).toEqual(formula);
    }
    expect(encodeFormulaHtml({ latex: '', display: 'inline' })).toMatchObject({
      attributes: { 'data-latex': '' },
      text: '\\square',
    });
  });

  it('reads legacy tagged data and rejects missing source, conflicting modes, or malformed metadata', () => {
    const legacy = formulaHtmlViewMatchers('inline')[1].attributes;
    const attrs = Object.fromEntries(Object.entries(legacy).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    const latex = '\\notACommand{3}';
    expect(decodeFormulaHtml('span', reader({ ...attrs, 'data-latex': latex }))).toEqual({ latex, display: 'inline' });
    expect(decodeFormulaHtml('span', reader(attrs))).toBeNull();
    expect(decodeFormulaHtml('div', reader({ ...attrs, 'data-latex': latex }))).toBeNull();
    expect(decodeFormulaHtml('span', reader({ ...attrs, 'data-latex': latex, 'data-fx-display': 'block' }))).toBeNull();
    const canonical = encodeFormulaHtml({ latex, display: 'block' });
    expect(decodeFormulaHtml('div', reader({ ...canonical.attributes, 'data-fx-id': '_bad', 'data-fx-numbered': 'yes' })))
      .toEqual({ latex, display: 'block' });
  });

  it('decodes valid references and uses a static label fallback', () => {
    expect(decodeFormulaReferenceHtml('span', reader({ 'data-fx-type': 'ref', 'data-fx-target': 'formula-1' }), ''))
      .toEqual({ target: 'formula-1', label: '[??]' });
    expect(decodeFormulaReferenceHtml('span', reader({ 'data-fx-type': 'formula', 'data-fx-target': 'formula-1' }), 'x'))
      .toBeNull();
  });
});

describe('shared formula IDs', () => {
  it('reserves both formulas and reference targets and retains the first ID on full import', () => {
    const ids = normalizeFormulaIds([undefined, 'shared', 'shared', 'fx-2'], ['fx-0']);
    expect(ids).toEqual(['fx-1', 'shared', 'fx-3', 'fx-2']);
  });

  it('remaps only unique references and gives missing or duplicate IDs fresh allocations', () => {
    const sources = ['shared', 'shared', 'unique', undefined];
    const refs = ['shared', 'unique', 'fx-0', undefined];
    const pasted = planFormulaPaste(sources, refs, ['fx-1', 'shared']);
    expect(pasted.formulaIds).toEqual(['fx-2', 'fx-3', 'fx-4', 'fx-5']);
    expect(pasted.referenceTargets).toEqual(['shared', 'fx-4', 'fx-0', undefined]);
    expect(planFormulaPaste(sources, refs, pasted.formulaIds).formulaIds[0]).toBe('fx-1');
  });
});
