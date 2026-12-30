import type { CdArrow, FormulaCdNode } from '../kernel/cd';
import { MATRIX_RULE_EM } from '../kernel/matrix-env';
import type { FormulaRow } from '../kernel/types';
import { layoutHorizontalArrowMark } from './stretchy-arrow';
import type { FormulaLayoutMark, MeasuredLayoutBox } from './types';

type MeasureRow = (row: FormulaRow, label: boolean) => MeasuredLayoutBox;

const HORIZONTAL_COMMANDS = { '>': 'xrightarrow', '<': 'xleftarrow', '=': 'xlongequal' } as const;
const HORIZONTAL_PADDING_EM = 5 / 6;
const HORIZONTAL_LABEL_OFFSET_EM = 5 / 36;
const ARROW_GAP_EM = 1 / 9;
const COLUMN_GAP_EM = 0.5;
const ROW_GAP_EM = 0.3;
const ROW_STRUT_EM = 3 * 0.431;

function arrowBox(arrow: CdArrow, width: number, height: number, ascent: number,
  children: MeasuredLayoutBox[], mark?: FormulaLayoutMark): MeasuredLayoutBox {
  return { kind: 'stretchyArrow', nodeId: arrow.id, x: 0, y: 0, width, height, ascent, children,
    marks: mark ? [mark] : undefined };
}

function measureSlot(row: FormulaRow, measure: MeasureRow, label: boolean, readonly: boolean): MeasuredLayoutBox {
  if (readonly && row.children.length === 0) {
    return { kind: 'row', nodeId: row.id, x: 0, y: 0, width: 0, height: 0, ascent: 0, children: [] };
  }
  return measure(row, label);
}

function layoutHorizontalArrow(
  arrow: CdArrow, command: keyof typeof HORIZONTAL_COMMANDS, fontSize: number, labels: MeasuredLayoutBox[],
): MeasuredLayoutBox {
  const [above, below] = labels;
  const width = Math.max(fontSize * 3,
    Math.max(above?.width ?? 0, below?.width ?? 0) + fontSize * HORIZONTAL_PADDING_EM);
  const gap = fontSize * ARROW_GAP_EM;
  const top = above?.height ? above.height + gap : 0;
  const { mark, height } = layoutHorizontalArrowMark(HORIZONTAL_COMMANDS[command], width, top, fontSize);
  for (const label of labels) label.x = (width - label.width) / 2 - fontSize * HORIZONTAL_LABEL_OFFSET_EM;
  if (below) below.y = top + height + (below.height ? gap : 0);
  return arrowBox(arrow, width, top + height + (below?.height ? gap + below.height : 0), top + height / 2, labels, mark);
}

function layoutVerticalArrow(arrow: CdArrow, fontSize: number, labels: MeasuredLayoutBox[]): MeasuredLayoutBox {
  const [left, right] = labels;
  const gap = fontSize * ARROW_GAP_EM;
  const shaftWidth = fontSize * (arrow.delimiter === '|' ? 0.334 : 0.522);
  const shaftHeight = Math.max(fontSize * 1.8, Math.max(left?.height ?? 0, right?.height ?? 0) + fontSize * 0.22);
  const width = shaftWidth + 2 * Math.max(left?.width ? left.width + gap : 0, right?.width ? right.width + gap : 0);
  const axis = width / 2;
  if (left) {
    left.x = axis - shaftWidth / 2 - (left.width ? gap + left.width : 0);
    left.y = (shaftHeight - left.height) / 2;
  }
  if (right) {
    right.x = axis + shaftWidth / 2 + (right.width ? gap : 0);
    right.y = (shaftHeight - right.height) / 2;
  }

  const strokeWidth = fontSize * MATRIX_RULE_EM;
  const inset = strokeWidth / 2;
  const top = inset;
  const bottom = shaftHeight - inset;
  const shaft = (x: number): string => `M ${x} ${top} V ${bottom}`;
  let path: string;
  if (arrow.delimiter === '|') {
    const doubleLineOffset = fontSize * 0.08;
    path = `${shaft(axis - doubleLineOffset)} ${shaft(axis + doubleLineOffset)}`;
  } else {
    const tip = arrow.delimiter === 'A' ? top : bottom;
    const wingY = tip + (arrow.delimiter === 'A' ? 0.20 : -0.20) * fontSize;
    // Leave room for the rounded stroke and the adjacent italic label ink.
    const wingX = shaftWidth / 2 - 1.25 * strokeWidth;
    path = `${shaft(axis)} M ${axis - wingX} ${wingY} L ${axis} ${tip} L ${axis + wingX} ${wingY}`;
  }
  return arrowBox(arrow, width, shaftHeight, shaftHeight / 2, labels, { role: 'stretchy-arrow', path, strokeWidth });
}

function layoutArrow(arrow: CdArrow, fontSize: number, measure: MeasureRow, readonly: boolean): MeasuredLayoutBox {
  const labels = arrow.labels?.map((label) => measureSlot(label, measure, true, readonly)) ?? [];
  switch (arrow.delimiter) {
    case '.': return arrowBox(arrow, 0, 0, 0, []);
    case '>': case '<': case '=': return layoutHorizontalArrow(arrow, arrow.delimiter, fontSize, labels);
    case 'V': case 'A': case '|': return layoutVerticalArrow(arrow, fontSize, labels);
  }
}

export function layoutCdNode(
  node: FormulaCdNode, fontSize: number, measureRow: MeasureRow, readonly = false,
): MeasuredLayoutBox {
  const columnWidths: number[] = [];
  const columnGap = fontSize * COLUMN_GAP_EM;
  const rowGap = fontSize * ROW_GAP_EM;
  const rows = node.rows.map((cells, rowIndex) => cells.map((cell, cellIndex) => {
    const column = rowIndex % 2 === 0 ? cellIndex : 2 * cellIndex;
    const box = cell.kind === 'object'
      ? measureSlot(cell.row, measureRow, false, readonly) : layoutArrow(cell, fontSize, measureRow, readonly);
    columnWidths[column] = Math.max(columnWidths[column] ?? 0, box.width);
    return { column, box };
  }));

  let width = 0;
  const columnCenters: number[] = [];
  for (const [column, measuredWidth] of columnWidths.entries()) {
    const columnWidth = measuredWidth ?? 0;
    if (column > 0) width += columnGap;
    columnCenters.push(width + columnWidth / 2);
    width += columnWidth;
  }

  let height = 0;
  const children: MeasuredLayoutBox[] = [];
  for (const [rowIndex, cells] of rows.entries()) {
    let ascent = fontSize * ROW_STRUT_EM * 0.7;
    let descent = fontSize * ROW_STRUT_EM * 0.3;
    for (const { box } of cells) {
      ascent = Math.max(ascent, box.ascent);
      descent = Math.max(descent, box.height - box.ascent);
    }
    if (rowIndex > 0) height += rowGap;
    for (const { column, box } of cells) {
      box.x = columnCenters[column] - box.width / 2;
      box.y = height + ascent - box.ascent;
      children.push(box);
    }
    height += ascent + descent;
  }
  return { kind: 'cd', nodeId: node.id, x: 0, y: 0, width: width || 2, height, ascent: height / 2, children };
}
