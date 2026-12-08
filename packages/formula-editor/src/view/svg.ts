import type { FormulaCaretSelection, FormulaDoc } from '../kernel/types';
import { DEFAULT_FONT_SIZE, FORMULA_FONT_FAMILY, layoutFormula } from '../layout/layout';
import type {
  FormulaLayout,
  FormulaLayoutBox,
  FormulaMetrics,
} from '../layout/types';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export interface SvgView {
  getElement(): SVGSVGElement;
  sync(doc: FormulaDoc, selection: FormulaCaretSelection): void;
  hitTest(clientX: number, clientY: number): FormulaCaretSelection | null;
  destroy(): void;
}

export interface SvgViewOptions {
  fontSize?: number;
}

export function createSvgView(
  document: Document,
  metrics: FormulaMetrics,
  options: SvgViewOptions = {},
): SvgView {
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg') as SVGSVGElement;
  svg.setAttribute('class', 'formula-editor__svg');
  svg.setAttribute('role', 'img');
  let layout: FormulaLayout | null = null;

  const sync = (doc: FormulaDoc, selection: FormulaCaretSelection): void => {
    layout = layoutFormula(doc, metrics, { fontSize });
    svg.replaceChildren();
    svg.setAttribute('width', String(layout.width));
    svg.setAttribute('height', String(layout.height));
    svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    svg.appendChild(appendBox(layout.root, selection, 0, 0));
    const caret = buildCaret(layout, selection);
    if (caret) {
      svg.appendChild(caret);
    }
  };

  const appendBox = (
    box: FormulaLayoutBox,
    selection: FormulaCaretSelection,
    parentX: number,
    parentY: number,
  ): SVGElement => {
    const group = document.createElementNS(SVG_NAMESPACE, 'g');
    group.setAttribute('data-fx-box', box.kind);
    group.setAttribute('data-fx-node-id', box.nodeId);
    group.setAttribute('transform', `translate(${box.x - parentX}, ${box.y - parentY})`);
    if (box.kind === 'row') {
      group.setAttribute('data-fx-row-id', box.nodeId);
      for (const child of box.children ?? []) {
        group.appendChild(appendBox(child, selection, box.x, box.y));
      }
      return group;
    }
    if (box.kind === 'symbol') {
      const text = document.createElementNS(SVG_NAMESPACE, 'text');
      text.setAttribute('x', String(box.width / 2));
      text.setAttribute('y', String(box.height / 2));
      text.setAttribute('dy', '0.1em');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('font-size', String(fontSize));
      text.setAttribute('font-family', FORMULA_FONT_FAMILY);
      text.setAttribute('fill', '#111827');
      text.textContent = box.text ?? '';
      group.appendChild(text);
      return group;
    }
    if (box.kind === 'placeholder') {
      group.setAttribute('data-fx-row-id', box.nodeId);
      const active = selection.rowId === box.nodeId;
      const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
      rect.setAttribute('width', String(box.width));
      rect.setAttribute('height', String(box.height));
      rect.setAttribute('rx', '3');
      rect.setAttribute('fill', active ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)');
      rect.setAttribute('stroke', active ? '#2563eb' : '#9ca3af');
      rect.setAttribute('stroke-dasharray', '4 3');
      group.appendChild(rect);
      return group;
    }
    for (const child of box.children ?? []) {
      group.appendChild(appendBox(child, selection, box.x, box.y));
    }
    const rule = document.createElementNS(SVG_NAMESPACE, 'line');
    rule.setAttribute('x1', '0');
    rule.setAttribute('x2', String(box.width));
    rule.setAttribute('y1', String((box.ruleY ?? 0) - box.y));
    rule.setAttribute('y2', String((box.ruleY ?? 0) - box.y));
    rule.setAttribute('stroke', '#111827');
    rule.setAttribute('stroke-width', '1');
    rule.setAttribute('data-fx-role', 'frac-rule');
    group.appendChild(rule);
    return group;
  };

  const buildCaret = (
    currentLayout: FormulaLayout,
    selection: FormulaCaretSelection,
  ): SVGElement | null => {
    const rowBox = findRowBox(currentLayout.root, selection.rowId);
    if (!rowBox) {
      return null;
    }
    const children = rowBox.children ?? [];
    const modelChildren = children.filter((child) => child.kind !== 'placeholder');
    const caretX =
      selection.offset === 0 || modelChildren.length === 0
        ? rowBox.x
        : modelChildren[selection.offset - 1].x + modelChildren[selection.offset - 1].width;
    const caret = document.createElementNS(SVG_NAMESPACE, 'line');
    caret.setAttribute('x1', String(caretX));
    caret.setAttribute('x2', String(caretX));
    caret.setAttribute('y1', String(rowBox.y));
    caret.setAttribute('y2', String(rowBox.y + rowBox.height));
    caret.setAttribute('stroke', '#2563eb');
    caret.setAttribute('stroke-width', '1.5');
    caret.setAttribute('data-fx-role', 'caret');
    return caret;
  };

  const findRowBox = (box: FormulaLayoutBox, rowId: string): FormulaLayoutBox | null => {
    if (box.kind === 'row' || box.kind === 'placeholder') {
      if (box.nodeId === rowId) {
        return box.kind === 'row' ? box : null;
      }
    }
    for (const child of box.children ?? []) {
      const found = findRowBox(child, rowId);
      if (found) {
        return found;
      }
    }
    return null;
  };

  const hitTest = (clientX: number, clientY: number): FormulaCaretSelection | null => {
    if (!layout) {
      return null;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    const screenMatrix = svg.getScreenCTM();
    const pointer = svg.createSVGPoint();
    pointer.x = clientX;
    pointer.y = clientY;
    const point = screenMatrix ? pointer.matrixTransform(screenMatrix.inverse()) : null;
    if (!point) {
      return null;
    }
    const { x: px, y: py } = point;
    const rowBoxes = collectRowBoxes(layout.root);
    let best: FormulaLayoutBox | null = null;
    let bestArea = Number.POSITIVE_INFINITY;
    for (const rowBox of rowBoxes) {
      if (containsPoint(rowBox, px, py)) {
        const area = rowBox.width * rowBox.height;
        if (area < bestArea) {
          best = rowBox;
          bestArea = area;
        }
      }
    }
    if (!best) {
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const rowBox of rowBoxes) {
        const centerX = rowBox.x + rowBox.width / 2;
        const centerY = rowBox.y + rowBox.height / 2;
        const distance = (centerX - px) ** 2 + (centerY - py) ** 2;
        if (distance < bestDistance) {
          best = rowBox;
          bestDistance = distance;
        }
      }
    }
    if (!best) {
      return null;
    }
    const children = (best.children ?? []).filter((child) => child.kind !== 'placeholder');
    if (children.length === 0) {
      return { rowId: best.nodeId, offset: 0 };
    }
    let offset = children.length;
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index];
      if (px < child.x + child.width / 2) {
        offset = index;
        break;
      }
    }
    return { rowId: best.nodeId, offset };
  };

  const collectRowBoxes = (box: FormulaLayoutBox): FormulaLayoutBox[] => {
    const rows: FormulaLayoutBox[] = [];
    if (box.kind === 'row') {
      rows.push(box);
    }
    for (const child of box.children ?? []) {
      rows.push(...collectRowBoxes(child));
    }
    return rows;
  };

  const containsPoint = (box: FormulaLayoutBox, px: number, py: number): boolean => {
    return px >= box.x - 1 && px <= box.x + box.width + 1 && py >= box.y - 1 && py <= box.y + box.height + 1;
  };

  return {
    getElement(): SVGSVGElement {
      return svg;
    },
    sync,
    hitTest,
    destroy(): void {
      svg.replaceChildren();
      layout = null;
    },
  };
}
