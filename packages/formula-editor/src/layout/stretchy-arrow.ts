import type { FormulaStretchyArrowNode } from '../kernel/types';
import type { FormulaLayoutMark, MeasuredLayoutBox } from './types';

type Direction = 'left' | 'right';
type HeadDirection = Direction | 'both';
type ArrowShape =
  | { kind: 'single' | 'double'; direction: HeadDirection }
  | { kind: 'half'; direction: Direction; wing: 'up' | 'down' }
  | { kind: 'harpoons' | 'hook'; direction: Direction }
  | { kind: 'equal' | 'mapsto' | 'tofrom' };

type ArrowGeometry = ArrowShape & { minWidth: number; height: number };

const arrowGeometry = {
  xhookleftarrow: { kind: 'hook', direction: 'left', minWidth: 1.08, height: 0.522 },
  xhookrightarrow: { kind: 'hook', direction: 'right', minWidth: 1.08, height: 0.522 },
  xLeftarrow: { kind: 'double', direction: 'left', minWidth: 1.526, height: 0.560 },
  xleftarrow: { kind: 'single', direction: 'left', minWidth: 1.469, height: 0.522 },
  xleftharpoondown: { kind: 'half', direction: 'left', wing: 'down', minWidth: 0.888, height: 0.522 },
  xleftharpoonup: { kind: 'half', direction: 'left', wing: 'up', minWidth: 0.888, height: 0.522 },
  xLeftrightarrow: { kind: 'double', direction: 'both', minWidth: 1.75, height: 0.560 },
  xleftrightarrow: { kind: 'single', direction: 'both', minWidth: 1.75, height: 0.522 },
  xleftrightharpoons: { kind: 'harpoons', direction: 'left', minWidth: 1.75, height: 0.716 },
  xlongequal: { kind: 'equal', minWidth: 0.888, height: 0.334 },
  xmapsto: { kind: 'mapsto', minWidth: 1.5, height: 0.522 },
  xRightarrow: { kind: 'double', direction: 'right', minWidth: 1.526, height: 0.560 },
  xrightarrow: { kind: 'single', direction: 'right', minWidth: 1.469, height: 0.522 },
  xrightharpoondown: { kind: 'half', direction: 'right', wing: 'down', minWidth: 0.888, height: 0.522 },
  xrightharpoonup: { kind: 'half', direction: 'right', wing: 'up', minWidth: 0.888, height: 0.522 },
  xrightleftharpoons: { kind: 'harpoons', direction: 'right', minWidth: 1.75, height: 0.716 },
  xtofrom: { kind: 'tofrom', minWidth: 1.75, height: 0.528 },
} as const satisfies Record<Exclude<FormulaStretchyArrowNode['command'], 'xtwoheadleftarrow' | 'xtwoheadrightarrow'>, ArrowGeometry>;

function arrowPath(
  shape: ArrowShape, width: number, top: number, height: number, fontSize: number, inset: number,
): string {
  const left = inset;
  const right = width - inset;
  const center = top + height / 2;
  const upperEdge = top + inset;
  const lowerEdge = top + height - inset;

  const opposite = (direction: Direction): Direction => direction === 'left' ? 'right' : 'left';
  const tip = (direction: Direction): number => direction === 'left' ? left : right;
  const inside = (direction: Direction, amount: number): number =>
    tip(direction) + (direction === 'left' ? amount : -amount) * fontSize;
  const shaft = (y: number, x1 = left, x2 = right) => 'M ' + x1 + ' ' + y + ' H ' + x2;
  const head = (direction: Direction, y: number, upper?: number, lower?: number): string => {
    const x = inside(direction, 0.20);
    const point = tip(direction) + ' ' + y;
    if (upper === undefined) return 'M ' + point + ' L ' + x + ' ' + lower;
    const start = 'M ' + x + ' ' + upper + ' L ' + point;
    return lower === undefined ? start : start + ' L ' + x + ' ' + lower;
  };

  switch (shape.kind) {
    case 'single':
    case 'double': {
      const ends: Direction[] = shape.direction === 'both' ? ['left', 'right'] : [shape.direction];
      const heads = ends.map((end) => head(end, center, upperEdge, lowerEdge));
      if (shape.kind === 'single') return [shaft(center), ...heads].join(' ');
      const x1 = ends.includes('left') ? inside('left', 0.10) : left;
      const x2 = ends.includes('right') ? inside('right', 0.10) : right;
      const upper = center - fontSize * 0.08;
      const lower = center + fontSize * 0.08;
      const joins = ends.map((end) => {
        const x = inside(end, 0.10);
        return 'M ' + x + ' ' + upper + ' L ' + tip(end) + ' ' + center + ' L ' + x + ' ' + lower;
      });
      return [shaft(upper, x1, x2), shaft(lower, x1, x2), ...joins, ...heads].join(' ');
    }
    case 'hook': {
      const end = opposite(shape.direction);
      const join = inside(end, 0.14);
      const x = tip(end);
      const hook = 'M ' + join + ' ' + center + ' Q ' + x + ' ' + center + ' ' + x + ' ' + (center - fontSize * 0.16);
      return [shaft(center, tip(shape.direction), join), head(shape.direction, center, upperEdge, lowerEdge), hook].join(' ');
    }
    case 'mapsto':
      return [shaft(center), head('right', center, upperEdge, lowerEdge), 'M ' + left + ' ' + upperEdge + ' V ' + lowerEdge].join(' ');
    case 'half':
      return [shaft(center), shape.wing === 'up' ? head(shape.direction, center, upperEdge) : head(shape.direction, center, undefined, lowerEdge)].join(' ');
    case 'equal':
      return [shaft(center - fontSize * 0.08), shaft(center + fontSize * 0.08)].join(' ');
    case 'harpoons': {
      const upper = center - fontSize * 0.10;
      const lower = center + fontSize * 0.10;
      return [shaft(upper), shaft(lower), head(shape.direction, upper, upperEdge), head(opposite(shape.direction), lower, undefined, lowerEdge)].join(' ');
    }
    case 'tofrom': {
      const upper = center - fontSize * 0.097;
      const lower = center + fontSize * 0.097;
      const wingHeight = fontSize * 0.07;
      return [shaft(upper), shaft(lower), head('right', upper, upper - wingHeight, upper + wingHeight),
        head('left', lower, lower - wingHeight, lower + wingHeight)].join(' ');
    }
  }
}

function twoHeadPath(
  direction: Direction, width: number, center: number, height: number, fontSize: number, inset: number,
): string {
  const x = direction === 'left' ? (value: number) => value : (value: number) => width - value;
  const tipHeight = height / 2 - inset;
  const tipDepth = fontSize * 0.20;
  const shaft = 'M ' + x(inset) + ' ' + center + ' H ' + x(width - inset);
  const tips = [inset, inset + fontSize * 0.16].map((tip) => (
    'M ' + x(tip + tipDepth) + ' ' + (center - tipHeight)
    + ' L ' + x(tip) + ' ' + center
    + ' L ' + x(tip + tipDepth) + ' ' + (center + tipHeight)
  ));
  return [shaft, ...tips].join(' ');
}

/** Draw the same contour as a standalone arrow, with width and position supplied by the CD cell. */
export function layoutHorizontalArrowMark(
  command: 'xleftarrow' | 'xrightarrow' | 'xlongequal', width: number, top: number, fontSize: number,
): { mark: FormulaLayoutMark; height: number } {
  const shape = arrowGeometry[command];
  const height = fontSize * shape.height;
  const strokeWidth = fontSize * 0.04;
  const path = arrowPath(shape, width, top, height, fontSize, strokeWidth / 2);
  return { mark: { role: 'stretchy-arrow', path, strokeWidth }, height };
}

export function layoutStretchyArrow(
  node: FormulaStretchyArrowNode,
  above: MeasuredLayoutBox,
  below: MeasuredLayoutBox | undefined,
  fontSize: number,
): MeasuredLayoutBox {
  const shape = node.command === 'xtwoheadleftarrow' || node.command === 'xtwoheadrightarrow'
    ? undefined : arrowGeometry[node.command];
  const aboveWidth = node.above.children.length > 0 ? above.width : 0;
  const belowWidth = node.below?.children.length ? (below?.width ?? 0) : 0;
  const width = Math.max(fontSize * (shape?.minWidth ?? 0.888), Math.max(aboveWidth, belowWidth) + fontSize * 0.68);
  const arrowHeight = fontSize * (shape?.height ?? 0.334);
  const gap = fontSize / 9;
  const arrowTop = above.height + gap;
  const arrowCenter = arrowTop + arrowHeight / 2;
  const ascent = arrowCenter + fontSize * 0.25;

  above.x = (width - above.width) / 2;
  if (below) {
    below.x = (width - below.width) / 2;
    below.y = arrowTop + arrowHeight + gap;
  }

  const strokeWidth = fontSize * 0.04;
  const inset = strokeWidth / 2;
  const path = shape
    ? arrowPath(shape, width, arrowTop, arrowHeight, fontSize, inset)
    : twoHeadPath(node.command === 'xtwoheadleftarrow' ? 'left' : 'right', width, arrowCenter, arrowHeight, fontSize, inset);

  return {
    kind: 'stretchyArrow',
    nodeId: node.id,
    x: 0,
    y: 0,
    width,
    height: Math.max(ascent, arrowTop + arrowHeight, below ? below.y + below.height : 0),
    ascent,
    children: below ? [above, below] : [above],
    marks: [{ role: 'stretchy-arrow', path, strokeWidth }],
  };
}
