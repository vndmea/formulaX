import type { FormulaStretchyArrowNode } from '../kernel/types';
import type { MeasuredLayoutBox } from './types';

export function layoutStretchyArrow(
  node: FormulaStretchyArrowNode,
  above: MeasuredLayoutBox,
  below: MeasuredLayoutBox | undefined,
  fontSize: number,
): MeasuredLayoutBox {
  const aboveWidth = node.above.children.length > 0 ? above.width : 0;
  const belowWidth = node.below?.children.length ? (below?.width ?? 0) : 0;
  const width = Math.max(fontSize * 0.888, Math.max(aboveWidth, belowWidth) + fontSize * 0.68);
  const arrowHeight = fontSize * 0.334;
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
  const tipHeight = arrowHeight / 2 - inset;
  const tipDepth = fontSize * 0.20;
  const tipSpacing = fontSize * 0.16;
  const x = node.command === 'xtwoheadleftarrow' ? (value: number) => value : (value: number) => width - value;
  const shaft = 'M ' + x(inset) + ' ' + arrowCenter + ' H ' + x(width - inset);
  const tips = [inset, inset + tipSpacing].map((tip) => (
    'M ' + x(tip + tipDepth) + ' ' + (arrowCenter - tipHeight)
    + ' L ' + x(tip) + ' ' + arrowCenter
    + ' L ' + x(tip + tipDepth) + ' ' + (arrowCenter + tipHeight)
  ));

  return {
    kind: 'stretchyArrow',
    nodeId: node.id,
    x: 0,
    y: 0,
    width,
    height: below ? Math.max(ascent, below.y + below.height) : ascent,
    ascent,
    children: below ? [above, below] : [above],
    marks: [{ role: 'stretchy-arrow', path: [shaft, ...tips].join(' '), strokeWidth }],
  };
}
