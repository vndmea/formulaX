import type { AstNode, Editor, TinyMCE } from 'tinymce';
import {
  decodeFormulaHtml,
  decodeFormulaReferenceHtml,
  encodeFormulaHtml,
  encodeFormulaReferenceHtml,
  normalizeFormulaIds,
  planFormulaPaste,
  validFormulaId,
  type FormulaHostRecord,
} from '@formulaxjs/formula-editor/host';

export const FORMULA_SELECTOR = 'span[data-latex],div[data-latex]';
export const REFERENCE_SELECTOR = 'span[data-fx-type="ref"][data-fx-target]';
export const PLACEHOLDER_SELECTOR = FORMULA_SELECTOR + ',' + REFERENCE_SELECTOR;
const FALLBACK_MARKER = 'data-fx-tiny-fallback';
const EMPTY_REFERENCE = '[??]';

export interface HostFormula {
  element: HTMLElement;
  record: FormulaHostRecord;
}

export function readFormula(element: Element): FormulaHostRecord | null {
  return decodeFormulaHtml(element.localName, { get: (name) => element.getAttribute(name) });
}

export function findFormulas(root: ParentNode): HostFormula[] {
  const formulas: HostFormula[] = [];
  for (const element of Array.from(root.querySelectorAll<HTMLElement>(FORMULA_SELECTOR))) {
    const record = readFormula(element);
    if (record) formulas.push({ element, record });
  }
  return formulas;
}

export function findReferences(root: ParentNode): HTMLSpanElement[] {
  return Array.from(root.querySelectorAll<HTMLSpanElement>(REFERENCE_SELECTOR))
    .filter((element) => decodeFormulaReferenceHtml(element.localName, { get: (name) => element.getAttribute(name) }, ''));
}

export function readFallback(element: HTMLElement): string {
  const saved = element.querySelector(':scope > [' + FALLBACK_MARKER + ']');
  return (saved?.textContent ?? element.textContent) || EMPTY_REFERENCE;
}

/**
 * Keep the canonical text in the editor DOM for TinyMCE's raw undo snapshots.
 * The disposable view is ignored by both HTML serialization and TinyMCE undo.
 */
export function createView(element: HTMLElement, fallback: string, block = false): HTMLElement {
  const document = element.ownerDocument;
  const source = document.createElement('span');
  source.setAttribute(FALLBACK_MARKER, '');
  source.hidden = true;
  source.textContent = fallback;
  const view = document.createElement(block ? 'div' : 'span');
  view.className = block ? 'fx-tiny-formula-view fx-tiny-formula-view--block' : 'fx-tiny-formula-view';
  view.setAttribute('data-mce-bogus', 'all');
  element.setAttribute('contenteditable', 'false');
  element.replaceChildren(source, view);
  return view;
}

type HostMarkup = ReturnType<typeof encodeFormulaHtml>;

function createElement(document: Document, encoded: HostMarkup): HTMLElement {
  const element = document.createElement(encoded.tag);
  for (const [attribute, value] of Object.entries(encoded.attributes)) element.setAttribute(attribute, value);
  element.textContent = encoded.text;
  return element;
}

export function newFormula(document: Document, record: FormulaHostRecord): HTMLElement {
  return createElement(document, encodeFormulaHtml(record));
}

export function newReference(document: Document, target: string, label: string): HTMLElement {
  return createElement(document, encodeFormulaReferenceHtml(target, label));
}

function astText(element: AstNode): string {
  if (element.type === 3) return element.value ?? '';
  if (element.type !== 1) return '';
  return element.children().map(astText).join('');
}

function astFallback(element: AstNode): string {
  const hidden = element.children().find((child) => child.attr(FALLBACK_MARKER) !== undefined);
  return astText(hidden ?? element) || EMPTY_REFERENCE;
}

export function configureMarkup(
  editor: Editor, tinymce: TinyMCE, formatRef: (target: string, fallback: string) => string,
): void {
  function normalize(nodes: AstNode[], exporting: boolean): void {
    for (const node of nodes) {
      const formula = decodeFormulaHtml(node.name, { get: (name) => node.attr(name) });
      let encoded: HostMarkup;
      if (formula) {
        encoded = encodeFormulaHtml(formula);
      } else {
        if (node.attr('data-latex') !== undefined) continue;
        const reference = decodeFormulaReferenceHtml(node.name, { get: (name) => node.attr(name) }, astFallback(node));
        if (!reference) continue;
        const { target, label } = reference;
        encoded = encodeFormulaReferenceHtml(target, exporting ? formatRef(target, label) : label);
      }
      const replacement = tinymce.html.Node.create(encoded.tag, encoded.attributes);
      const text = new tinymce.html.Node('#text', 3);
      text.value = encoded.text;
      replacement.append(text);
      if (!exporting) replacement.attr('contenteditable', 'false');
      node.replace(replacement);
    }
  }
  editor.parser.addNodeFilter('span,div', (nodes) => normalize(nodes, false));
  editor.serializer.addNodeFilter('span,div', (nodes) => normalize(nodes, true));
  if (editor.selection.serializer !== editor.serializer) {
    editor.selection.serializer.addNodeFilter('span,div', (nodes) => normalize(nodes, true));
  }
}

export function reservedIds(root: ParentNode): string[] {
  return [
    ...findFormulas(root).map(({ record }) => record.id),
    ...findReferences(root).map((element) => element.getAttribute('data-fx-target')),
  ].filter(validFormulaId);
}

export function normalizeIds(formulas: readonly HostFormula[], references: readonly HTMLSpanElement[]): void {
  const normalized = normalizeFormulaIds(
    formulas.map(({ record }) => record.id),
    references.map((element) => element.getAttribute('data-fx-target')),
  );
  for (const [index, formula] of formulas.entries()) {
    const id = normalized[index];
    if (!id || id === formula.record.id) continue;
    formula.element.setAttribute('data-fx-id', id);
    formula.record = { ...formula.record, id };
  }
}

export function preparePaste(fragment: ParentNode, destination: ParentNode, issued: Iterable<string>): string[] {
  const formulas = findFormulas(fragment);
  if (!formulas.length) return [];
  const references = findReferences(fragment);
  const result = planFormulaPaste(
    formulas.map(({ record }) => record.id),
    references.map((element) => element.getAttribute('data-fx-target')),
    reservedIds(destination).concat(Array.from(issued)),
  );
  for (const [index, { element }] of formulas.entries()) {
    const id = result.formulaIds[index];
    if (id) element.setAttribute('data-fx-id', id);
  }
  for (const [index, reference] of references.entries()) {
    const target = result.referenceTargets[index];
    if (target) reference.setAttribute('data-fx-target', target);
  }
  return result.formulaIds;
}
