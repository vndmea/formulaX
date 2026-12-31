import type { FormulaDoc } from '../kernel/types';
import { MATHML_NS, type MathMLTree } from '../mathml/contracts';
import { buildMathMLTree } from '../mathml/export';

function createMathElement(document: Document, tree: MathMLTree): Element {
  const element = document.createElementNS(MATHML_NS, tree.tag);
  for (const [name, value] of Object.entries(tree.attrs ?? {})) {
    if (name !== 'xmlns') element.setAttribute(name, value);
  }
  for (const child of tree.children ?? []) {
    element.append(typeof child === 'string' ? document.createTextNode(child) : createMathElement(document, child));
  }
  return element;
}

/** Build only from the exporter’s bounded presentation tree, never clipboard or serialized XML. */
export function createMathMLTrack(
  document: Document,
  doc: FormulaDoc,
  display: 'inline' | 'block',
): HTMLSpanElement | undefined {
  const result = buildMathMLTree(doc, { display, annotation: false });
  if (!result.ok) return undefined;
  const wrapper = document.createElement('span');
  wrapper.className = 'formula-mathml';
  Object.assign(wrapper.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    padding: '0',
    margin: '0',
    border: '0',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  wrapper.appendChild(createMathElement(document, result.tree));
  return wrapper;
}

/** Expose the exact labels that were drawn, once and outside the mathematical structure. */
export function syncMathMLNumbering(track: HTMLSpanElement, ...drawings: Element[]): void {
  const labels: string[] = [];
  for (const drawing of drawings) {
    for (const label of drawing.querySelectorAll('[data-fx-role="equation-number"]')) {
      const text = label.textContent?.trim();
      if (text) labels.push(text);
    }
  }
  const existing = track.querySelector('.formula-mathml__numbers');
  if (!labels.length) {
    existing?.remove();
    return;
  }
  const text = (labels.length === 1 ? 'Equation ' : 'Equations ') + labels.join(', ');
  if (existing) {
    if (existing.textContent !== text) existing.textContent = text;
    return;
  }
  const numbers = track.ownerDocument.createElement('span');
  numbers.className = 'formula-mathml__numbers';
  numbers.textContent = text;
  track.appendChild(numbers);
}
