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

/** The first placed cell supplies the baseline of a top-level multiline display. */
export function firstLayoutBaseline(root: MeasuredBox, multilineId?: string): number {
  const line = root.visualLines?.[0];
  if (multilineId !== undefined) {
    const cellContainer = root.children?.slice(line?.start ?? 0, line?.end)
      .find((child) => child.nodeId === multilineId);
    const firstCell = cellContainer?.children?.[0];
    if (cellContainer && firstCell) {
      return root.y + cellContainer.y + firstCell.y + (firstCell.visualLines?.[0]?.baseline ?? firstCell.ascent);
    }
  }
  return root.y + root.ascent;
}
