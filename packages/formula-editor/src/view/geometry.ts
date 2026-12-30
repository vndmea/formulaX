import type { FormulaLayout, FormulaLayoutBox } from '../layout/types';

export interface BoxBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface PaintHit {
  bounds: BoxBounds;
  row: FormulaLayoutBox;
  overflow: boolean;
}

interface ViewX {
  direction: -1 | 1;
  origin: number;
}

const INITIAL_X: ViewX = { direction: 1, origin: 0 };

export function displayX(x: number, map = INITIAL_X): number {
  return map.origin + map.direction * x;
}

export function sourceX(x: number, map = INITIAL_X): number {
  return map.direction * (x - map.origin);
}

export function childrenX(box: FormulaLayoutBox, map = INITIAL_X): ViewX {
  if (!box.mirrorX) return map;
  return { direction: map.direction === 1 ? -1 : 1, origin: displayX(2 * box.x + box.width, map) };
}

export function boxBounds(box: FormulaLayoutBox, outset = 0, map = INITIAL_X): BoxBounds {
  const start = displayX(box.x, map);
  const end = displayX(box.x + box.width, map);
  return {
    left: Math.min(start, end) - outset,
    top: box.y - outset,
    right: Math.max(start, end) + outset,
    bottom: box.y + box.height + outset,
  };
}

export function unionBounds(a: BoxBounds | undefined, b: BoxBounds | undefined): BoxBounds | undefined {
  if (!a || !b) return a ?? b;
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  };
}

export function containsPoint(bounds: BoxBounds, { x, y }: { x: number; y: number }, tolerance = 0): boolean {
  return x >= bounds.left - tolerance && x <= bounds.right + tolerance
    && y >= bounds.top - tolerance && y <= bounds.bottom + tolerance;
}

export function measureViewGeometry(root: FormulaLayoutBox) {
  const rows = new Map<string, FormulaLayoutBox>();
  const rowMaps = new Map<string, ViewX>();
  const hiddenRows = new Set<string>();
  const paintHits: PaintHit[] = [];
  const overflowBoxes = new Map<FormulaLayoutBox, BoxBounds>();
  let overflowBounds: BoxBounds | undefined;
  let hasBoxEffects = false;

  function visit(box: FormulaLayoutBox, row: FormulaLayoutBox, map: ViewX, hidden: boolean, overflow: boolean): BoxBounds | undefined {
    if (box.kind === 'row') {
      row = box;
      rows.set(box.nodeId, box);
      rowMaps.set(box.nodeId, map);
      if (hidden) hiddenRows.add(box.nodeId);
    }
    overflow ||= box.paintOverflow === true;
    hasBoxEffects ||= box.boxCommand !== undefined;
    const childMap = childrenX(box, map);
    if (hidden || box.hiddenContent) {
      for (const child of box.children ?? []) visit(child, row, childMap, true, overflow);
      return undefined;
    }

    // Backgrounds are painted before their editable children, decoration strokes after them.
    let bounds: BoxBounds | undefined;
    if (box.background !== undefined || box.border !== undefined || box.kind === 'placeholder' || box.text?.trim()) {
      bounds = boxBounds(box, 0, map);
      paintHits.push({ row, bounds, overflow });
    }
    for (const child of box.children ?? []) {
      bounds = unionBounds(bounds, visit(child, row, childMap, false, overflow));
    }
    if (box.marks?.length || box.decoration?.shapes.length || box.ruleY !== undefined) {
      const outset = (box.marks ?? []).reduce((max, { role, strokeWidth }) =>
        Math.max(max, role === 'rule' ? 0 : (strokeWidth ?? 1.25) / 2), box.ruleY === undefined ? 0 : 0.5);
      const ink = boxBounds(box, outset, map);
      bounds = unionBounds(bounds, ink);
      paintHits.push({ row, bounds: ink, overflow });
    }
    if (box.paintOverflow && bounds) {
      overflowBoxes.set(box, bounds);
      overflowBounds = unionBounds(overflowBounds, bounds);
    }
    return bounds;
  }

  visit(root, root, INITIAL_X, false, false);
  return { rows, rowMaps, hiddenRows, overflowBoxes, overflowBounds, hasBoxEffects, paintHits };
}

export function viewBounds(layout: FormulaLayout, geometry = measureViewGeometry(layout.root), focus?: BoxBounds): BoxBounds {
  const minimumSize = geometry.hasBoxEffects ? 2 : 0;
  const logical = { left: 0, top: 0, right: Math.max(minimumSize, layout.width), bottom: Math.max(minimumSize, layout.height) };
  return unionBounds(logical, unionBounds(geometry.overflowBounds, focus)) ?? logical;
}
