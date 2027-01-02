import { isNumberingControl } from '../kernel/multiline-env';
import { getSelectionRange } from '../kernel/selection';
import type { FormulaCaretSelection, FormulaDoc, FormulaSelection } from '../kernel/types';
import { paintedFaceIds } from '../layout/typography';
import type { FontController } from '../metrics/font-controller';
import { fitFormulaInk, readonlyViewBounds } from './ink-bounds';
import { layoutFormula } from '../layout/layout';
import { DEFAULT_FONT_SIZE } from '../layout/constants';
import type { FormulaLayout, FormulaLayoutBox, FormulaLayoutWrapOptions, FormulaMetrics, FormulaNumberingPlacement, FormulaVisualLine } from '../layout/types';
import { applyFormulaSvgSize, createPlaceholder, createSvgLine, drawFormulaContent, stylePlaceholder } from './draw';
import { type BoxBounds, boxBounds, childrenX, containsPoint, displayX, measureViewGeometry, placeholderInset, sourceX, unionBounds, viewBounds } from './geometry';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export interface SvgView {
  getElement(): SVGSVGElement;
  refreshFonts(relayout: boolean): void;
  setNumberingView(placement: FormulaNumberingPlacement): void;
  sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void;
  hitTest(clientX: number, clientY: number, extendLineEnd?: boolean): FormulaCaretSelection | null;
  hitStructure(clientX: number, clientY: number): { start: FormulaCaretSelection; end: FormulaCaretSelection } | null;
  isReflected(rowId: string): boolean;
  moveDiagramHorizontal(selection: FormulaCaretSelection, direction: -1 | 1): FormulaCaretSelection | null;
  moveVisualLine(selection: FormulaCaretSelection, direction: -1 | 1): FormulaCaretSelection | null;
  destroy(): void;
}

export interface SvgViewOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  displayMode?: boolean;
  fontSize?: number;
  fonts?: FontController;
}

export function createSvgView(document: Document, metrics: FormulaMetrics, options: SvgViewOptions = {}): SvgView {
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('class', 'formula-editor__svg');
  svg.setAttribute('role', 'img');
  svg.style.flexShrink = '0';
  if (options.wrap !== false) {
    // Indivisible structures still fit without clipping when they cannot wrap.
    svg.style.maxInlineSize = '100%';
    svg.style.height = 'auto';
  }
  const highlights = document.createElementNS(SVG_NAMESPACE, 'g');
  const content = document.createElementNS(SVG_NAMESPACE, 'g');
  if (options.fonts) content.setAttribute('data-fx-formula-paint', '');
  const adornments = document.createElementNS(SVG_NAMESPACE, 'g');
  highlights.setAttribute('pointer-events', 'none');
  adornments.setAttribute('pointer-events', 'none');
  svg.append(highlights, content, adornments);
  let placeholders: Map<string, SVGRectElement> = new Map();
  let layout: FormulaLayout | null = null;
  let inkBounds: BoxBounds | undefined;
  let geometry: ReturnType<typeof measureViewGeometry> | undefined;
  let renderedDoc: FormulaDoc | undefined;
  let renderedWidth: number | undefined;
  let hasInvisibleItems = false;
  let activePlaceholder: SVGRectElement | undefined;
  let hiddenSlot: BoxBounds | undefined;
  let activeRowId: string | undefined;
  let affinity: { offset: number; line: number } | undefined;
  let numbering: FormulaNumberingPlacement = options;

  function sync(doc: FormulaDoc, selection: FormulaSelection, maxWidth?: number): void {
    if (!layout || !geometry || renderedDoc !== doc || renderedWidth !== maxWidth) {
      const layoutAt = (width: number | undefined) => layoutFormula(doc, metrics, {
        ...numbering, numberPlacement: 'svg', fontSize, maxWidth: width,
        displayMode: options.displayMode, wrap: options.wrap,
      });
      const fittingWidth = options.wrap !== false && maxWidth !== undefined && maxWidth > 0 ? maxWidth : undefined;
      if (options.fonts || fittingWidth !== undefined) {
        const fitted = fitFormulaInk((width) => layoutAt(width ?? maxWidth),
          (candidate) => readonlyViewBounds(document, candidate, metrics, fontSize), fittingWidth);
        layout = fitted.layout;
        inkBounds = fitted.bounds;
      } else {
        layout = layoutAt(maxWidth);
        inkBounds = undefined;
      }
      geometry = measureViewGeometry(layout.root);
      hasInvisibleItems = [...geometry.rows.values()].some((row) => row.children?.some(isInvisibleItem));
      renderedDoc = doc;
      renderedWidth = maxWidth;
      const drawn = drawFormulaContent(document, layout, fontSize);
      placeholders = drawn.placeholders;
      activePlaceholder = undefined;
      content.replaceChildren(drawn.content);
      if (options.fonts) {
        options.fonts.commit(svg, paintedFaceIds(layout.root));
      }
    }

    highlights.replaceChildren();
    adornments.replaceChildren();
    const range = getSelectionRange(doc, selection);
    activeRowId = selection.rowId;
    const rowId = range?.row.id ?? selection.rowId;
    const row = geometry.rows.get(rowId);
    const rowMap = geometry.rowMaps.get(rowId);
    const hiddenRow = row && geometry.hiddenRows.has(rowId) ? row : undefined;
    let focusBounds: BoxBounds | undefined = hiddenRow ? boxBounds(hiddenRow, 0, rowMap) : undefined;
    if (activePlaceholder) {
      stylePlaceholder(activePlaceholder, false);
    }
    activePlaceholder = range ? undefined : placeholders.get(selection.rowId);
    if (activePlaceholder) {
      stylePlaceholder(activePlaceholder, true);
    }
    hiddenSlot = undefined;
    if (hiddenRow && !range) {
      const placeholder = hiddenRow.children?.find((child) => child.kind === 'placeholder');
      if (placeholder) {
        hiddenSlot = boxBounds(placeholder, -placeholderInset(placeholder), rowMap);
        const rect = createPlaceholder(document, placeholder, boxBounds(placeholder, 0, rowMap).left, placeholder.y);
        rect.setAttribute('data-fx-role', 'hidden-placeholder');
        stylePlaceholder(rect, true);
        adornments.appendChild(rect);
      }
    }
    let caretX: number | undefined;
    if (range) {
      for (const part of [range, ...(range.followingCells ?? [])]) {
        const selectedRow = geometry.rows.get(part.row.id);
        if (!selectedRow) continue;
        const selectedRowMap = geometry.rowMaps.get(part.row.id);
        const items = modelItems(selectedRow).slice(part.start, part.end);
        for (const [index, item] of items.entries()) {
          const offset = part.start + index;
          if (range.followingCells && isNumberingControl(part.row.children[offset])) continue;
          const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
          const invisible = isInvisibleItem(item);
          const line = invisible && selectedRow === layout.root
            ? layout.lines.find((candidate) => offset >= candidate.start && offset < candidate.end) : undefined;
          const spacingY = line?.y ?? selectedRow.y;
          const spacingHeight = line?.height ?? selectedRow.height;
          const ink = geometry.overflowBoxes.get(item);
          rect.setAttribute('x', String(ink?.left ?? boxBounds(item, 0, selectedRowMap).left));
          rect.setAttribute('y', String(ink?.top ?? (invisible ? spacingY : item.y)));
          rect.setAttribute('width', String(ink ? ink.right - ink.left : (invisible ? Math.abs(item.width) || 1 : item.width)));
          rect.setAttribute('height', String(ink ? ink.bottom - ink.top : (invisible ? spacingHeight : item.height)));
          rect.setAttribute('fill', 'rgba(37, 99, 235, 0.18)');
          rect.setAttribute('data-fx-role', 'selection');
          highlights.appendChild(rect);
        }
      }
    } else if (row) {
      const lineIndex = row === layout.root ? lineForOffset(layout, selection.offset) : -1;
      const visualLine = layout.lines[lineIndex];
      const slot = geometry.slots.get(rowId) ?? hiddenSlot;
      const inset = slot ? Math.min(2.5, (slot.right - slot.left) / 4, (slot.bottom - slot.top) / 4) : 0;
      const height = visualLine?.height ?? row.height;
      const y = slot ? slot.top + inset : visualLine?.y ?? row.y;
      const bottom = slot ? slot.bottom - inset : y + (height || (geometry.hasBoxEffects ? fontSize : 0));
      let x = slot ? (rowMap?.direction === -1 ? slot.right - inset : slot.left + inset)
        : displayX(offsetX(row, selection.offset, visualLine), rowMap);
      if (!slot) {
        // Keep the taller parent-line caret visually separate from a child's dashed edge.
        for (const edge of geometry.slots.values()) {
          if (edge.top >= bottom || edge.bottom <= y) continue;
          if (Math.abs(x - edge.left) < 0.75) {
            x = edge.left - 2.5;
            break;
          }
          if (Math.abs(x - edge.right) < 0.75) {
            x = edge.right + 2.5;
            break;
          }
        }
      }
      const line = createSvgLine(document, x, y, x, bottom, '#2563eb', 'caret');
      if (slot && inset < 1.5) line.setAttribute('stroke-width', String(inset));
      adornments.appendChild(line);
      if (bottom > layout.height && !height) focusBounds = { left: x, top: y, right: x, bottom };
      caretX = x;
    }
    const logical = viewBounds(layout, geometry, focusBounds);
    const bounds = unionBounds(logical, inkBounds) ?? logical;
    if (hasInvisibleItems) bounds.right = Math.max(bounds.right, bounds.left + 2);
    const caretOutside = caretX !== undefined && (caretX < bounds.left || caretX > bounds.right);
    svg.style.overflow = hasInvisibleItems || geometry.hasBoxEffects || caretOutside ? 'visible' : '';
    applyFormulaSvgSize(svg, bounds);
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
    if (!layout || !geometry || !point) {
      return null;
    }
    let slotId: string | undefined;
    let slotArea = Number.POSITIVE_INFINITY;
    for (const [rowId, bounds] of geometry.slots) {
      const area = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
      if (area <= slotArea && containsPoint(bounds, point)) {
        slotId = rowId;
        slotArea = area;
      }
    }
    if (hiddenSlot && activeRowId && containsPoint(hiddenSlot, point)) slotId = activeRowId;
    if (slotId) {
      const row = geometry.rows.get(slotId);
      if (row) {
        affinity = undefined;
        const x = sourceX(point.x, geometry.rowMaps.get(slotId));
        return { rowId: slotId, offset: offsetNearX(row, x, undefined, point.y) };
      }
    }

    let best = layout.root;
    let smallest = Number.POSITIVE_INFINITY;
    for (const row of geometry.rows.values()) {
      const area = row.width * row.height;
      const bounds = boxBounds(row, 0, geometry.rowMaps.get(row.nodeId));
      if (!geometry.hiddenRows.has(row.nodeId) && containsPoint(bounds, point, 1) && area <= smallest) {
        smallest = area;
        best = row;
      }
    }
    if (geometry.overflowBounds && containsPoint(geometry.overflowBounds, point)) {
      const paint = geometry.paintHits.filter(({ bounds }) => containsPoint(bounds, point));
      // A reserved space inside an overlap can expose ink from a neighboring row.
      if (paint.length) {
        best = (paint.find(({ row }) => row.nodeId === activeRowId && row !== layout?.root) ?? paint.at(-1))?.row ?? best;
      }
    }
    if (best !== layout.root) {
      affinity = undefined;
      const x = sourceX(point.x, geometry.rowMaps.get(best.nodeId));
      return { rowId: best.nodeId, offset: offsetNearX(best, x, undefined, point.y) };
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
    const offset = offsetNearX(best, point.x, line, point.y);
    affinity = { offset, line: lineIndex };
    return { rowId: best.nodeId, offset };
  }

  function hitStructure(clientX: number, clientY: number): { start: FormulaCaretSelection; end: FormulaCaretSelection } | null {
    const point = coordinates(clientX, clientY);
    if (!layout || !geometry || !point) {
      return null;
    }
    for (const row of [...geometry.rows.values()].reverse()) {
      if (geometry.hiddenRows.has(row.nodeId)) continue;
      const map = geometry.rowMaps.get(row.nodeId);
      for (const [index, node] of modelItems(row).entries()) {
        // symbol/function 是文字原子（无子行）：不作为结构命中目标；
        // operator 的字形盒是 symbol kind，但 operator 盒本身带子行，仍可命中。
        if (node.kind !== 'symbol' && node.kind !== 'function' && node.kind !== 'declaration' && node.kind !== 'breakControl' && node.width >= 0
          && containsPoint(boxBounds(node, 0, map), point, 1)
          && (node.hiddenContent || !node.children?.some((child) => containsPoint(boxBounds(child, 0, childrenX(node, map)), point, 1)))) {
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
    if (geometry?.diagrams.has(selection.rowId)) return moveInDiagram(selection, direction, 'vertical');
    if (!layout || layout.root.nodeId !== selection.rowId) {
      return null;
    }
    const currentLine = lineForOffset(layout, selection.offset);
    const index = currentLine + direction;
    const target = layout.lines[index];
    if (!target) {
      return null;
    }
    const x = offsetX(layout.root, selection.offset, layout.lines[currentLine]);
    const offset = offsetNearX(layout.root, x, target);
    affinity = { offset, line: index };
    return { rowId: selection.rowId, offset };
  }

  function moveInDiagram(
    selection: FormulaCaretSelection, direction: -1 | 1, axis: 'horizontal' | 'vertical',
  ): FormulaCaretSelection | null {
    const diagram = geometry?.diagrams.get(selection.rowId);
    const row = geometry?.rows.get(selection.rowId);
    if (!geometry || !diagram || !row) return null;
    const vertical = axis === 'vertical';
    const map = geometry.rowMaps.get(row.nodeId);
    const sourceForward = (map?.direction ?? 1) === direction;
    if (!vertical && selection.offset !== (sourceForward ? modelItems(row).length : 0)) return null;

    const bounds = boxBounds(row, 0, map);
    const x = displayX(offsetX(row, selection.offset), map);
    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;
    let nearest: FormulaLayoutBox | undefined;
    let score = Number.POSITIVE_INFINITY;
    for (const slot of diagram.slots) {
      if (slot === row) continue;
      const rect = boxBounds(slot, 0, geometry.rowMaps.get(slot.nodeId));
      const ahead = direction * (vertical
        ? (rect.top + rect.bottom) / 2 - centerY
        : (rect.left + rect.right) / 2 - centerX);
      if (ahead <= 0.001) continue;
      const cross = vertical
        ? Math.max(rect.left - x, x - rect.right, 0)
        : Math.max(rect.top - centerY, centerY - rect.bottom, 0);
      const distance = ahead ** 2 + cross ** 2;
      if (distance < score) {
        nearest = slot;
        score = distance;
      }
    }
    if (nearest) {
      const targetMap = geometry.rowMaps.get(nearest.nodeId);
      const offset = vertical ? offsetNearX(nearest, sourceX(x, targetMap))
        : (targetMap?.direction ?? 1) === direction ? 0 : modelItems(nearest).length;
      return { rowId: nearest.nodeId, offset };
    }
    if (vertical) return null;
    const index = modelItems(diagram.outer).indexOf(diagram.box);
    const outerDirection = geometry.rowMaps.get(diagram.outer.nodeId)?.direction ?? 1;
    return index < 0 ? null : { rowId: diagram.outer.nodeId, offset: index + Number(direction === outerDirection) };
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
    refreshFonts(relayout) {
      if (relayout) renderedDoc = undefined;
      else options.fonts?.reveal(svg);
    },
    setNumberingView(placement) {
      numbering = placement;
      renderedDoc = undefined;
    },
    sync,
    hitTest,
    hitStructure,
    isReflected(rowId) { return geometry?.rowMaps.get(rowId)?.direction === -1; },
    moveDiagramHorizontal(selection, direction) { return moveInDiagram(selection, direction, 'horizontal'); },
    moveVisualLine,
    destroy() {
      svg.replaceChildren();
      placeholders.clear();
      activePlaceholder = undefined;
      activeRowId = undefined;
      geometry = undefined;
      renderedDoc = undefined;
      layout = null;
    },
  };
}

function modelItems(row: FormulaLayoutBox): FormulaLayoutBox[] {
  return (row.children ?? []).filter((child) => child.kind !== 'placeholder');
}

function isInvisibleItem(box: FormulaLayoutBox): boolean {
  return box.kind === 'declaration' || box.kind === 'breakControl' || box.hiddenContent === true || box.horizontalSpacing === true
    || (box.kind === 'box' && box.width === 0);
}

function alignmentLineEnd(
  root: FormulaLayoutBox,
  line: FormulaVisualLine,
  point: DOMPoint,
): FormulaLayoutBox | undefined {
  const items = modelItems(root).slice(line.start, line.end).filter((item) => item.kind !== 'declaration');
  const lastItem = items.at(-1);
  if (lastItem?.kind !== 'multiline') return undefined;

  const cells = lastItem.children?.filter((child) => child.kind === 'row') ?? [];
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

function offsetX(row: FormulaLayoutBox, offset: number, line?: FormulaVisualLine): number {
  const items = modelItems(row);
  const start = line?.start ?? 0;
  const item = items[offset - 1];
  if (offset > start && item) return item.x + item.width;
  return lineOriginX(row, items, start, line?.end ?? items.length);
}

function lineOriginX(row: FormulaLayoutBox, items: FormulaLayoutBox[], start: number, end: number): number {
  return items.slice(start, end).some((item) => item.horizontalSpacing && item.width < 0) ? items[start].x : row.x;
}

function offsetNearX(row: FormulaLayoutBox, x: number, visualLine?: FormulaVisualLine, y?: number): number {
  const items = modelItems(row);
  const start = visualLine?.start ?? 0;
  const end = visualLine?.end ?? items.length;
  if (items.slice(start, end).some(isInvisibleItem)) {
    for (let index = end - 1; index >= start; index -= 1) {
      const item = items[index];
      if (item.height > 0 && !isInvisibleItem(item) && x >= item.x && x <= item.x + item.width
        && (y === undefined || (y >= item.y && y <= item.y + item.height))) {
        return x <= item.x + item.width / 2 ? index : index + 1;
      }
    }
    let nearest = start;
    let distance = Math.abs(lineOriginX(row, items, start, end) - x);
    for (let index = start; index < end; index += 1) {
      const nextDistance = Math.abs(items[index].x + items[index].width - x);
      if (nextDistance < distance) {
        distance = nextDistance;
        nearest = index + 1;
      }
    }
    return nearest;
  }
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
