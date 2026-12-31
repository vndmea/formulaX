import type { FormulaDisplay } from '../numbering/core';

const legacyFormulaAttribute = 'data-formula-next';
const formulaSelector = { 'data-fx-type': 'formula', 'data-latex': true } as const;

export interface FormulaHostRecord {
  readonly latex: string;
  readonly display: FormulaDisplay;
  readonly id?: string;
  readonly numbered?: boolean;
}

interface AttributeReader {
  get(name: string): string | null | undefined;
}

interface FormulaHtml {
  readonly tag: 'span' | 'div';
  readonly attributes: Record<string, string>;
  readonly text: string;
}

export function validFormulaId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/u.test(value);
}

export function formulaHtmlViewMatchers(display: FormulaDisplay): {
  name: 'span' | 'div';
  attributes: Record<string, string | true>;
}[] {
  if (display === 'block') {
    return [
      { name: 'div', attributes: { ...formulaSelector, 'data-fx-display': 'block' } },
      { name: 'div', attributes: { [legacyFormulaAttribute]: 'true', 'data-fx-display': 'block', 'data-latex': true } },
    ];
  }
  return [
    { name: 'span', attributes: { ...formulaSelector, 'data-fx-display': 'inline' } },
    { name: 'span', attributes: { [legacyFormulaAttribute]: 'true', 'data-latex': true } },
  ];
}

export function decodeFormulaHtml(tag: string, attrs: AttributeReader): FormulaHostRecord | null {
  const display = attrs.get('data-fx-display');
  const type = attrs.get('data-fx-type');
  const latex = attrs.get('data-latex');
  const legacy = !type && attrs.get(legacyFormulaAttribute) === 'true';
  if (typeof latex !== 'string' || (type !== 'formula' && !legacy)) return null;

  const block = tag === 'div' && display === 'block';
  const inline = tag === 'span' && (display === 'inline' || (legacy && display == null));
  if (!block && !inline) return null;

  const id = attrs.get('data-fx-id');
  const numbered = attrs.get('data-fx-numbered');
  return {
    latex,
    display: block ? 'block' : 'inline',
    ...(validFormulaId(id) ? { id } : {}),
    ...(numbered === 'true' || numbered === 'false' ? { numbered: numbered === 'true' } : {}),
  };
}

export function encodeFormulaHtml(formula: FormulaHostRecord): FormulaHtml {
  return {
    tag: formula.display === 'block' ? 'div' : 'span',
    attributes: {
      'data-fx-type': 'formula',
      'data-fx-display': formula.display,
      'data-latex': formula.latex,
      ...(validFormulaId(formula.id) ? { 'data-fx-id': formula.id } : {}),
      ...(typeof formula.numbered === 'boolean' ? { 'data-fx-numbered': String(formula.numbered) } : {}),
    },
    text: formula.latex || '\\square',
  };
}

export function encodeFormulaReferenceHtml(target: string, label: string): FormulaHtml {
  return {
    tag: 'span',
    attributes: { 'data-fx-type': 'ref', 'data-fx-target': target },
    text: label,
  };
}

export function decodeFormulaReferenceHtml(
  tag: string,
  attrs: AttributeReader,
  text: string,
): { target: string; label: string } | null {
  const target = attrs.get('data-fx-target');
  if (tag !== 'span' || attrs.get('data-fx-type') !== 'ref' || !validFormulaId(target)) return null;
  return { target, label: text || '[??]' };
}
