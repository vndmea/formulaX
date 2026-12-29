import { getSelectionRange } from '../kernel/selection';
import type { FormulaCaretSelection, FormulaDoc, FormulaSelection } from '../kernel/types';
import { DEFAULT_FONT_SIZE, layoutFormula } from '../layout/layout';
import type { FormulaLayout, FormulaLayoutBox, FormulaMetrics, FormulaVisualLine } from '../layout/types';
import { applyFormulaSvgSize, createSvgLine, drawFormulaContent, stylePlaceholder } from './draw';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export interface SvgView {
  getElement(): SVGSVGElement;
  sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void;
  hitTest(clientX: number, clientY: number, extendLineEnd?: boolean): FormulaCaretSelection | null;
  hitStructure(clientX: number, clientY: number): { start: FormulaCaretSelection; end: FormulaCaretSelection } | null;
  moveVisualLine(selection: FormulaCaretSelection, direction: -1 | 1): FormulaCaretSelection | null;
  destroy(): void;
}

export interface SvgViewOptions {
  displayMode?: boolean;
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
  let placeholders: Map<string, SVGRectElement> = new Map();
  let layout: FormulaLayout | null = null;
  let renderedDoc: FormulaDoc | undefined;
  let renderedWidth: number | undefined;
  let activePlaceholder: SVGRectElement | undefined;
  let affinity: { offset: number; line: number } | undefined;

  function sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void {
    if (!layout || renderedDoc !== doc || renderedWidth !== maxWidth) {
      layout = layoutFormula(doc, metrics, { fontSize, maxWidth, displayMode: options.displayMode });
      renderedDoc = doc;
      renderedWidth = maxWidth;
      applyFormulaSvgSize(svg, layout);
      const drawn = drawFormulaContent(document, layout, fontSize);
      placeholders = drawn.placeholders;
      activePlaceholder = undefined;
      content.replaceChildren(drawn.content);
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

  function buildCaret(current: FormulaLayout, selection: FormulaCaretSelection): SVGElement | null {
    const row = [...rows(current.root)].find((box) => box.nodeId === selection.rowId);
    if (!row) {
      return null;
    }
    const lineIndex = row === current.root ? lineForOffset(current, selection.offset) : -1;
    const visualLine = current.lines[lineIndex];
    const x = offsetX(row, selection.offset, visualLine?.start ?? 0);
    const y = visualLine?.y ?? row.y;
    return createSvgLine(document, x, y, x, y + (visualLine?.height ?? row.height), '#2563eb', 'caret');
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

  function hitTest(clientX: number, clientY: number, extendLineEnd = true): FormulaCaretSelection | null {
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
    const line = layout.lines[lineIndex];
    if (extendLineEnd && point.y >= line.y && point.y <= line.y + line.height) {
      const lastCell = alignmentLineEnd(best, line, point);
      if (lastCell) {
        affinity = undefined;
        return { rowId: lastCell.nodeId, offset: modelItems(lastCell).length };
      }
    }
    const offset = offsetNearX(best, point.x, line);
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
        // symbol/function 是文字原子（无子行）：不作为结构命中目标；
        // operator 的字形盒是 symbol kind，但 operator 盒本身带子行，仍可命中。
        if (node.kind !== 'symbol' && node.kind !== 'function' && contains(node, point) && !node.children?.some((child) => contains(child, point))) {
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

function alignmentLineEnd(
  root: FormulaLayoutBox,
  line: FormulaVisualLine,
  point: DOMPoint,
): FormulaLayoutBox | undefined {
  const items = modelItems(root).slice(line.start, line.end);
  const lastItem = items.at(-1);
  if (lastItem?.kind !== 'multiline') return undefined;

  const cells = lastItem.children ?? [];
  const hit = cells.find((cell) => point.y >= cell.y && point.y <= cell.y + cell.height);
  if (!hit) return undefined;

  // The layout centers cells of one alignment row on the same vertical coordinate.
  const center = hit.y + hit.height / 2;
  for (let index = cells.length - 1; index >= 0; index -= 1) {
    const cell = cells[index];
    if (Math.abs(cell.y + cell.height / 2 - center) < 0.00001) {
      return point.x >= cell.x + cell.width ? cell : undefined;
    }
  }
  return undefined;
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
