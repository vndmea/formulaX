import type { FormulaAccentEntry, FormulaOverUnderEntry } from '../kernel/accents';
import type { FormulaAccentNode, FormulaOverUnderNode } from '../kernel/types';
import type { FormulaDecorationShape, FormulaLayoutDecoration, MeasuredLayoutBox } from './types';

type AccentDecoration = NonNullable<FormulaAccentEntry['decoration']>;
type OverUnderDecoration = NonNullable<FormulaOverUnderEntry['decoration']>;
type PointFormatter = (x: number, y: number) => string;

const OVER_UNDER_SIZES: Readonly<Record<OverUnderDecoration, { minWidth: number; height: number }>> = {
  underbar: { minWidth: 0, height: 0.04 },
  bracket: { minWidth: 1.6, height: 0.44 },
  group: { minWidth: 0.888, height: 0.342 },
  segment: { minWidth: 0.888, height: 0.522 },
  left: { minWidth: 0.888, height: 0.522 },
  right: { minWidth: 0.888, height: 0.522 },
  leftright: { minWidth: 0.888, height: 0.522 },
  'double-right': { minWidth: 0.888, height: 0.56 },
  'left-harpoon': { minWidth: 0.888, height: 0.522 },
  'right-harpoon': { minWidth: 0.888, height: 0.522 },
};

export function layoutAccentDecoration(
  node: FormulaAccentNode,
  spec: FormulaAccentEntry & { decoration: AccentDecoration },
  base: MeasuredLayoutBox,
  fontSize: number,
): MeasuredLayoutBox {
  const { command, decoration } = spec;
  const count = decoration === 'dots' ? (command === 'dddot' ? 3 : 4) : 0;
  const width = count === 0 ? base.width : (count === 3 ? 0.41 : 0.57) * fontSize;
  const above = decoration !== 'tilde';
  const children = node.base.children.length;
  const tier = children < 2 ? 0 : children === 2 ? 1 : children < 6 ? 2 : 3;
  const height = (decoration === 'dots' ? 0.12
    : (above ? [0.24, 0.30, 0.30, 0.42] : [0.26, 0.286, 0.30, 0.34])[tier]) * fontSize;
  const shapes = accentShapes(decoration, count, width, height, fontSize);
  return placeDecoration(node, base, undefined, { command, width, height, fontSize, shapes }, above, above ? 0.05 : 0.12);
}

export function layoutOverUnderDecoration(
  node: FormulaOverUnderNode,
  decoration: OverUnderDecoration,
  above: boolean,
  base: MeasuredLayoutBox,
  note: MeasuredLayoutBox | undefined,
  fontSize: number,
): MeasuredLayoutBox {
  const size = OVER_UNDER_SIZES[decoration];
  const width = Math.max(base.width, size.minWidth * fontSize);
  const heightEm = !above && decoration === 'bracket' ? 0.41 : size.height;
  const height = heightEm * fontSize;
  const shapes = width === 0 ? [] : overUnderShapes(decoration, above, width / fontSize, heightEm, fontSize);
  return placeDecoration(node, base, note, { command: node.command, width, height, fontSize, shapes }, above, decoration === 'bracket' ? 0.1 : 0.05);
}

/** Stack around the base's existing baseline. A wide note only expands the outer box. */
function placeDecoration(
  node: FormulaAccentNode | FormulaOverUnderNode,
  base: MeasuredLayoutBox,
  note: MeasuredLayoutBox | undefined,
  geometry: Omit<FormulaLayoutDecoration, 'x' | 'y'>,
  above: boolean,
  gapEm: number,
): MeasuredLayoutBox {
  const width = Math.max(base.width, geometry.width, note?.width ?? 0);
  const gap = gapEm * geometry.fontSize;
  const noteGap = 0.20 * geometry.fontSize;
  const noteExtent = note ? note.height + noteGap : 0;
  const decoration: FormulaLayoutDecoration = {
    ...geometry,
    x: (width - geometry.width) / 2,
    y: above ? noteExtent : base.height + gap,
  };
  base.x = (width - base.width) / 2;
  base.y = above ? decoration.y + decoration.height + gap : 0;
  if (note) {
    note.x = (width - note.width) / 2;
    note.y = above ? 0 : decoration.y + decoration.height + noteGap;
  }
  return {
    kind: node.type,
    nodeId: node.id,
    x: 0,
    y: 0,
    width,
    height: base.height + geometry.height + gap + noteExtent,
    ascent: base.y + base.ascent,
    children: note ? [base, note] : [base],
    decoration,
  };
}

function accentShapes(
  decoration: AccentDecoration,
  count: number,
  width: number,
  height: number,
  fontSize: number,
): FormulaDecorationShape[] {
  if (decoration === 'dots') {
    return Array.from({ length: count }, (_, index) => ({
      kind: 'circle',
      cx: width / 2 + (index - (count - 1) / 2) * 0.16 * fontSize,
      cy: height / 2,
      radius: 0.045 * fontSize,
    }));
  }
  if (width === 0) return [];
  const strokeWidth = Math.min(0.04 * fontSize, width / 2);
  const inset = strokeWidth / 2;
  if (decoration === 'check') {
    return [stroke(
      `M ${inset} ${0.20 * height} L ${width / 2} ${0.72 * height} L ${width - inset} ${0.20 * height}`,
      strokeWidth,
    )];
  }
  const span = width - 2 * inset;
  return [stroke(
    `M ${inset} ${0.56 * height}`
      + ` C ${inset + 0.17 * span} ${0.20 * height}, ${inset + 0.33 * span} ${0.20 * height}, ${width / 2} ${0.50 * height}`
      + ` C ${inset + 0.67 * span} ${0.80 * height}, ${inset + 0.83 * span} ${0.80 * height}, ${width - inset} ${0.44 * height}`,
    strokeWidth,
  )];
}

function overUnderShapes(
  decoration: OverUnderDecoration,
  above: boolean,
  width: number,
  height: number,
  fontSize: number,
): FormulaDecorationShape[] {
  const center = height / 2;
  const rectangle = (left: number, top: number, right: number, bottom: number): FormulaDecorationShape => ({
    kind: 'rect', x: left * fontSize, y: top * fontSize,
    width: (right - left) * fontSize, height: (bottom - top) * fontSize,
  });
  if (decoration === 'underbar') return [rectangle(0, 0, width, height)];
  if (decoration === 'bracket') {
    const edgeTop = above ? 0.03 : 0;
    const beamTop = above ? 0.03 : 0.29;
    return [
      rectangle(0, beamTop, width, beamTop + 0.12),
      rectangle(0, edgeTop, 0.12, height),
      rectangle(width - 0.12, edgeTop, width, height),
    ];
  }
  if (decoration === 'group') {
    const point: PointFormatter = (x, y) => `${x * fontSize} ${(above ? y : height - y) * fontSize}`;
    return [stroke(
      `M ${point(0.04, 0.26)} C ${point(0.16, 0.22)}, ${point(0.21, 0.04)}, ${point(0.44, 0.04)}`
        + ` L ${point(width - 0.44, 0.04)} C ${point(width - 0.21, 0.04)}, ${point(width - 0.16, 0.22)}, ${point(width - 0.04, 0.26)}`,
      0.08 * fontSize,
    )];
  }
  if (decoration === 'segment') {
    return [
      rectangle(0, center - 0.02, width, center + 0.02),
      rectangle(0, center - 0.167, 0.04, center + 0.167),
      rectangle(width - 0.04, center - 0.167, width, center + 0.167),
    ];
  }
  return [arrow(decoration, width, center, fontSize)];
}

function arrow(
  decoration: 'left' | 'right' | 'leftright' | 'double-right' | 'left-harpoon' | 'right-harpoon',
  width: number,
  center: number,
  fontSize: number,
): FormulaDecorationShape {
  const leftward = decoration === 'left' || decoration === 'left-harpoon';
  const point: PointFormatter = (x, y) => `${(leftward ? width - x : x) * fontSize} ${y * fontSize}`;
  const tip = width - 0.02;
  const rightHead = (length: number, rise: number) =>
    `M ${point(tip - length, center - rise)} L ${point(tip, center)} L ${point(tip - length, center + rise)}`;
  let path: string;
  if (decoration === 'double-right') {
    const shaftEnd = tip - 0.265 * 0.11 / 0.255;
    path = rightHead(0.265, 0.255)
      + ` M ${point(0, center - 0.11)} L ${point(shaftEnd, center - 0.11)}`
      + ` M ${point(0, center + 0.11)} L ${point(shaftEnd, center + 0.11)}`;
  } else if (decoration === 'leftright') {
    path = rightHead(0.25, 0.24)
      + ` M ${point(0.27, center - 0.24)} L ${point(0.02, center)} L ${point(0.27, center + 0.24)}`
      + ` M ${point(0.02, center)} L ${point(tip, center)}`;
  } else {
    const shaft = `M ${point(0, center)} L ${point(tip, center)}`;
    path = decoration === 'left-harpoon' || decoration === 'right-harpoon'
      ? shaft + ` L ${point(tip - 0.25, center - 0.24)}`
      : shaft + ' ' + rightHead(0.25, 0.24);
  }
  return stroke(path, 0.04 * fontSize);
}

function stroke(path: string, strokeWidth: number): FormulaDecorationShape {
  return { kind: 'path', path, strokeWidth };
}
