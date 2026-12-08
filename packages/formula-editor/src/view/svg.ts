import { getSelectionRange } from '../kernel/selection';
import type { FormulaCaretSelection, FormulaDoc, FormulaSelection } from '../kernel/types';
import { DEFAULT_FONT_SIZE, FORMULA_FONT_FAMILY, layoutFormula } from '../layout/layout';
import type { FormulaLayout, FormulaLayoutBox, FormulaMetrics, FormulaVisualLine } from '../layout/types';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export interface SvgView {
  getElement(): SVGSVGElement;
  sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void;
  hitTest(clientX: number, clientY: number): FormulaCaretSelection | null;
  hitStructure(clientX: number, clientY: number): { start: FormulaCaretSelection; end: FormulaCaretSelection } | null;
  moveVisualLine(selection: FormulaCaretSelection, direction: -1 | 1): FormulaCaretSelection | null;
  destroy(): void;
}

export interface SvgViewOptions {
  fontSize?: number;
}

export function createSvgView(document: Document, metrics: FormulaMetrics, options: SvgViewOptions = {}): SvgView {
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('class', 'formula-editor__svg');
  svg.setAttribute('role', 'img');
  svg.style.flexShrink = '0';
  const highlights = document.createElementNS(SVG_NAMESPACE, 'g');
  const content = document.createElementNS(SVG_NAMESPACE, 'g');
  const adornments = document.createElementNS(SVG_NAMESPACE, 'g');
  highlights.setAttribute('pointer-events', 'none');
  adornments.setAttribute('pointer-events', 'none');
  svg.append(highlights, content, adornments);
  const placeholders = new Map<string, SVGRectElement>();
  let layout: FormulaLayout | null = null;
  let renderedDoc: FormulaDoc | undefined;
  let renderedWidth: number | undefined;
  let activePlaceholder: SVGRectElement | undefined;
  let affinity: { offset: number; line: number } | undefined;

  function sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void {
    if (!layout || renderedDoc !== doc || renderedWidth !== maxWidth) {
      layout = layoutFormula(doc, metrics, { fontSize, maxWidth });
      renderedDoc = doc;
      renderedWidth = maxWidth;
      svg.setAttribute('width', String(layout.width));
      svg.setAttribute('height', String(layout.height));
      svg.setAttribute('viewBox', '0 0 ' + layout.width + ' ' + layout.height);
      placeholders.clear();
      activePlaceholder = undefined;
      content.replaceChildren(appendBox(layout.root, 0, 0));
    }

    highlights.replaceChildren();
    adornments.replaceChildren();
    const range = getSelectionRange(doc, selection);
    if (activePlaceholder) {
      stylePlaceholder(activePlaceholder, false);
    }
    activePlaceholder = range ? undefined : placeholders.get(selection.rowId);
    if (activePlaceholder) {
      stylePlaceholder(activePlaceholder, true);
    }
    if (range) {
      const row = [...rows(layout.root)].find((box) => box.nodeId === range.row.id);
      for (const item of row ? modelItems(row).slice(range.start, range.end) : []) {
        const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
        rect.setAttribute('x', String(item.x));
        rect.setAttribute('y', String(item.y));
        rect.setAttribute('width', String(item.width));
        rect.setAttribute('height', String(item.height));
        rect.setAttribute('fill', 'rgba(37, 99, 235, 0.18)');
        rect.setAttribute('data-fx-role', 'selection');
        highlights.appendChild(rect);
      }
    } else {
      const caret = buildCaret(layout, selection);
      if (caret) {
        adornments.appendChild(caret);
      }
    }
  }

  function stylePlaceholder(rect: SVGRectElement, active: boolean): void {
    rect.setAttribute('fill', active ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)');
    rect.setAttribute('stroke', active ? '#2563eb' : '#9ca3af');
  }

  function appendBox(box: FormulaLayoutBox, parentX: number, parentY: number): SVGElement {
    const group = document.createElementNS(SVG_NAMESPACE, 'g');
    group.setAttribute('data-fx-box', box.kind);
    group.setAttribute('data-fx-node-id', box.nodeId);
    group.setAttribute('transform', 'translate(' + (box.x - parentX) + ', ' + (box.y - parentY) + ')');

    if (box.kind === 'row' || box.kind === 'placeholder') {
      group.setAttribute('data-fx-row-id', box.nodeId);
    }
    if (box.kind === 'symbol') {
      const text = document.createElementNS(SVG_NAMESPACE, 'text');
      text.setAttribute('x', String(box.width / 2));
      text.setAttribute('y', String(box.height / 2));
      text.setAttribute('dy', '0.1em');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('font-size', String(box.fontSize ?? fontSize));
      text.setAttribute('font-family', FORMULA_FONT_FAMILY);
      text.setAttribute('fill', '#111827');
      text.textContent = box.text ?? '';
      group.appendChild(text);
      return group;
    }
    if (box.kind === 'placeholder') {
      const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
      rect.setAttribute('width', String(box.width));
      rect.setAttribute('height', String(box.height));
      rect.setAttribute('rx', '3');
      stylePlaceholder(rect, false);
      placeholders.set(box.nodeId, rect);
      rect.setAttribute('stroke-dasharray', '4 3');
      group.appendChild(rect);
      return group;
    }
    for (const child of box.children ?? []) {
      group.appendChild(appendBox(child, box.x, box.y));
    }
    for (const mark of box.marks ?? []) {
      const path = document.createElementNS(SVG_NAMESPACE, 'path');
      path.setAttribute('d', mark.path);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#111827');
      path.setAttribute('stroke-width', '1.25');
      path.setAttribute('data-fx-role', mark.role);
      group.appendChild(path);
    }
    if (box.ruleY !== undefined) {
      group.appendChild(line(0, box.ruleY - box.y, box.width, box.ruleY - box.y, '#111827', 'frac-rule'));
    }
    return group;
  }

  function line(x1: number, y1: number, x2: number, y2: number, stroke: string, role: string): SVGLineElement {
    const element = document.createElementNS(SVG_NAMESPACE, 'line');
    element.setAttribute('x1', String(x1));
    element.setAttribute('x2', String(x2));
    element.setAttribute('y1', String(y1));
    element.setAttribute('y2', String(y2));
    element.setAttribute('stroke', stroke);
    element.setAttribute('stroke-width', role === 'caret' ? '1.5' : '1');
    element.setAttribute('data-fx-role', role);
    return element;
  }

  function buildCaret(current: FormulaLayout, selection: FormulaCaretSelection): SVGElement | null {
    const row = [...rows(current.root)].find((box) => box.nodeId === selection.rowId);
    if (!row) {
      return null;
    }
    const lineIndex = row === current.root ? lineForOffset(current, selection.offset) : -1;
    const visualLine = current.lines[lineIndex];
    const x = offsetX(row, selection.offset, visualLine?.start ?? 0);
    const y = visualLine?.y ?? row.y;
    return line(x, y, x, y + (visualLine?.height ?? row.height), '#2563eb', 'caret');
  }

  function coordinates(clientX: number, clientY: number): DOMPoint | null {
    if (!layout || typeof svg.createSVGPoint !== 'function') {
      return null;
    }
    const matrix = svg.getScreenCTM();
    if (!matrix) {
      return null;
    }
    const pointer = svg.createSVGPoint();
    pointer.x = clientX;
    pointer.y = clientY;
    return pointer.matrixTransform(matrix.inverse());
  }

  function hitTest(clientX: number, clientY: number): FormulaCaretSelection | null {
    const point = coordinates(clientX, clientY);
    if (!layout || !point) {
      return null;
    }
    let best = layout.root;
    let smallest = Number.POSITIVE_INFINITY;
    for (const row of rows(layout.root)) {
      const area = row.width * row.height;
      if (contains(row, point) && area <= smallest) {
        smallest = area;
        best = row;
      }
    }
    if (best !== layout.root) {
      affinity = undefined;
      return { rowId: best.nodeId, offset: offsetNearX(best, point.x) };
    }
    const lineIndex = nearestVisualLine(layout.lines, point.y);
    const offset = offsetNearX(best, point.x, layout.lines[lineIndex]);
    affinity = { offset, line: lineIndex };
    return { rowId: best.nodeId, offset };
  }

  function hitStructure(clientX: number, clientY: number): { start: FormulaCaretSelection; end: FormulaCaretSelection } | null {
    const point = coordinates(clientX, clientY);
    if (!layout || !point) {
      return null;
    }
    for (const row of [...rows(layout.root)].reverse()) {
      for (const [index, node] of modelItems(row).entries()) {
        if (node.kind !== 'symbol' && contains(node, point) && !node.children?.some((child) => contains(child, point))) {
          return {
            start: { rowId: row.nodeId, offset: index },
            end: { rowId: row.nodeId, offset: index + 1 },
          };
        }
      }
    }
    return null;
  }

  function moveVisualLine(selection: FormulaCaretSelection, direction: -1 | 1): FormulaCaretSelection | null {
    if (!layout || layout.root.nodeId !== selection.rowId) {
      return null;
    }
    const currentLine = lineForOffset(layout, selection.offset);
    const index = currentLine + direction;
    const target = layout.lines[index];
    if (!target) {
      return null;
    }
    const x = offsetX(layout.root, selection.offset, layout.lines[currentLine].start);
    const offset = offsetNearX(layout.root, x, target);
    affinity = { offset, line: index };
    return { rowId: selection.rowId, offset };
  }

  function lineForOffset(current: FormulaLayout, offset: number): number {
    if (affinity?.offset === offset) {
      const hinted = current.lines[affinity.line];
      if (hinted && offset >= hinted.start && offset <= hinted.end) {
        return affinity.line;
      }
    }
    const index = current.lines.findIndex((item) => offset < item.end);
    return index < 0 ? current.lines.length - 1 : index;
  }

  return {
    getElement: () => svg,
    sync,
    hitTest,
    hitStructure,
    moveVisualLine,
    destroy() {
      svg.replaceChildren();
      placeholders.clear();
      activePlaceholder = undefined;
      renderedDoc = undefined;
      layout = null;
    },
  };
}

function* rows(box: FormulaLayoutBox): Generator<FormulaLayoutBox> {
  if (box.kind === 'row') {
    yield box;
  }
  for (const child of box.children ?? []) {
    yield* rows(child);
  }
}

function modelItems(row: FormulaLayoutBox): FormulaLayoutBox[] {
  return (row.children ?? []).filter((child) => child.kind !== 'placeholder');
}

function offsetX(row: FormulaLayoutBox, offset: number, start: number): number {
  if (offset <= start) {
    return row.x;
  }
  const item = modelItems(row)[offset - 1];
  return item ? item.x + item.width : row.x;
}

function offsetNearX(row: FormulaLayoutBox, x: number, visualLine?: FormulaVisualLine): number {
  const items = modelItems(row);
  const start = visualLine?.start ?? 0;
  const end = visualLine?.end ?? items.length;
  for (let index = start; index < end; index += 1) {
    if (x < items[index].x + items[index].width / 2) {
      return index;
    }
  }
  return end;
}

function nearestVisualLine(lines: FormulaVisualLine[], y: number): number {
  let distance = Number.POSITIVE_INFINITY;
  let nearest = 0;
  for (const [index, item] of lines.entries()) {
    const delta = Math.max(item.y - y, y - item.y - item.height, 0);
    if (delta < distance) {
      distance = delta;
      nearest = index;
    }
  }
  return nearest;
}

function contains(box: FormulaLayoutBox, point: DOMPoint): boolean {
  return point.x >= box.x - 1 && point.x <= box.x + box.width + 1
    && point.y >= box.y - 1 && point.y <= box.y + box.height + 1;
}
