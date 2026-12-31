import type { MeasuredBox } from './context';
import type { FormulaLayoutBox } from './types';

export function absoluteBox(box: MeasuredBox, parentX: number, parentY: number): FormulaLayoutBox {
  const { x, y, children, ruleY, visualLines, ...rest } = box;
  void visualLines;
  const left = x + parentX;
  const top = y + parentY;
  return {
    ...rest,
    x: left,
    y: top,
    children: children?.map((child) => absoluteBox(child, left, top)),
    ruleY: ruleY === undefined ? undefined : top + ruleY,
  };
}
