import {
  ALIGN_INNER_GAP_EM,
  ALIGN_PAIR_GAP_EM,
  ALIGNAT_GAP_EM,
  MULTILINE_ROW_GAP_EM,
  SUBSTACK_ROW_GAP_EM,
  isCenteredEnv,
  isNumberingEnv,
  isPairsArgEnv,
} from '../kernel/multiline-env';
import type { FormulaMultilineNode, FormulaRow, FormulaSubstackNode } from '../kernel/types';
import { isRowTransparent } from './break-controls';
import type { MeasuredLayoutBox } from './types';

// Keep cumulative explicit row gaps within the drawing coordinate range.
const MAX_EXTRA_ROW_GAP_PX = 2 ** 20;

interface RowLabel {
  box: MeasuredLayoutBox;
  /** Explicit labels are attached to an out-of-flow anchor in the original cell. */
  attached?: { cell: MeasuredLayoutBox; anchor: MeasuredLayoutBox };
}

function hasRowBody(cells: FormulaRow[]): boolean {
  return cells.some((cell) => cell.children.some((node) => !isRowTransparent(node)));
}

/** Layout the actual cell grid first, then position equation labels in a shared right gutter. */
export function layoutMultilineNode(
  node: FormulaMultilineNode,
  rowBoxes: MeasuredLayoutBox[][],
  fontSize: number,
  makeAutoLabel?: (number: number, rowIndex: number) => MeasuredLayoutBox,
  suppressLabels = false,
): MeasuredLayoutBox {
  const numberingEnvironment = isNumberingEnv(node.env);
  const centered = isCenteredEnv(node.env);
  const isAlignedat = isPairsArgEnv(node.env);
  // Legacy alignedat sizes to its declared 2n columns. In the new environments
  // n is a validation limit only, even when the declared limit dwarfs the grid.
  const columns = !numberingEnvironment && node.pairs !== undefined
    ? node.pairs * 2
    : rowBoxes.reduce((count, row) => Math.max(count, row.length), 1);

  const columnWidths: number[] = new Array(columns).fill(0);
  const emptyWidths: number[] | undefined = numberingEnvironment && isAlignedat ? [] : undefined;
  const rowHeights = rowBoxes.map((row) => {
    let height = 0;
    for (const [column, cell] of row.entries()) {
      const widths = emptyWidths && cell.children?.some((child) => child.kind === 'placeholder')
        ? emptyWidths : columnWidths;
      widths[column] = Math.max(widths[column] ?? 0, cell.width);
      height = Math.max(height, cell.height);
    }
    return height;
  });

  const gapAfter = (column: number): number => {
    if (isAlignedat) {
      return fontSize * ALIGNAT_GAP_EM;
    }
    if (centered) {
      return 0;
    }
    return fontSize * (column % 2 === 0 ? ALIGN_INNER_GAP_EM : ALIGN_PAIR_GAP_EM);
  };

  // An empty slot in a short row fits the existing column without shifting its anchors.
  emptyWidths?.forEach((width, column) => {
    if (columnWidths[column] === 0) {
      columnWidths[column] = width;
    }
  });
  let contentWidth = 0;
  const columnStarts = columnWidths.map((width, column) => {
    const x = contentWidth;
    contentWidth += width + (column < columns - 1 ? gapAfter(column) : 0);
    return x;
  });

  const labels: (RowLabel | undefined)[] = [];
  const bodyRows = numberingEnvironment ? node.rows.map(hasRowBody) : [];
  let counter = 0;
  let widestLabel = 0;
  if (numberingEnvironment && !suppressLabels) {
    for (const [row, cells] of rowBoxes.entries()) {
      let label: RowLabel | undefined;
      for (const cell of cells) {
        const anchor = cell.children?.find((item) => item.kind === 'formulaTag');
        const box = anchor?.children?.[0];
        if (anchor && box) {
          label = { box, attached: { cell, anchor } };
          break;
        }
      }
      if (!label && makeAutoLabel && !node.env.endsWith('*') && bodyRows[row]
        && !node.rows[row].some((cell) => cell.children.some((item) => item.type === 'numberSuppression'))) {
        counter += 1;
        label = { box: makeAutoLabel(counter, row) };
      }
      if (label) {
        labels[row] = label;
        widestLabel = Math.max(widestLabel, label.box.width);
        rowHeights[row] = Math.max(rowHeights[row], label.box.height);
      }
    }
  }

  const width = widestLabel > 0 ? contentWidth + fontSize + widestLabel : contentWidth;
  const rowGap = fontSize * MULTILINE_ROW_GAP_EM * (node.arraystretch ?? 1);
  const autoLabels: MeasuredLayoutBox[] = [];
  let height = 0;
  let remainingExtraGap = MAX_EXTRA_ROW_GAP_PX;
  for (const [row, cells] of rowBoxes.entries()) {
    const rowHeight = rowHeights[row];
    for (const [column, cell] of cells.entries()) {
      const placeholder = emptyWidths && cell.children?.find((child) => child.kind === 'placeholder');
      if (placeholder) {
        cell.width = Math.min(cell.width, columnWidths[column]);
        placeholder.width = cell.width;
      }
      const spareWidth = columnWidths[column] - cell.width;
      const offset = centered ? spareWidth / 2 : column % 2 === 0 ? spareWidth : 0;
      cell.x = columnStarts[column] + offset;
      cell.y = height + (rowHeight - cell.height) / 2;
    }
    const label = labels[row];
    if (label) {
      const x = width - label.box.width;
      const y = height + (rowHeight - label.box.height) / 2;
      if (label.attached) {
        label.box.x = x - label.attached.cell.x - label.attached.anchor.x;
        label.box.y = y - label.attached.cell.y - label.attached.anchor.y;
      } else {
        label.box.x = x;
        label.box.y = y;
        autoLabels.push(label.box);
      }
    }

    if (row === rowBoxes.length - 1) {
      height += rowHeight;
      continue;
    }
    height += rowHeight + rowGap;
    const gap = node.rowGaps?.[row];
    if (remainingExtraGap > 0 && gap && bodyRows[row] && bodyRows[row + 1]) {
      const gapEm = Number.parseFloat(gap);
      // Compare before converting to pixels: a finite em value can overflow when scaled.
      const extraGap = gapEm >= remainingExtraGap / fontSize ? remainingExtraGap : gapEm * fontSize;
      height += extraGap;
      remainingExtraGap -= extraGap;
    }
  }

  if (!numberingEnvironment) {
    // Retain the P9 height computation order for existing environments.
    height = rowHeights.reduce((sum, rowHeight) => sum + rowHeight, (rowBoxes.length - 1) * rowGap);
  }
  return {
    kind: 'multiline',
    nodeId: node.id,
    x: 0,
    y: 0,
    width,
    height,
    ascent: height / 2,
    children: [...rowBoxes.flat(), ...autoLabels],
  };
}

/**
 * 布局 \substack 节点（5-P9）：脚本尺寸（字号 ×0.7）、单列居中、行距 0.05em。
 * 整体 Ord（算符上下限位典型）。cellBoxes 为已按 0.7× 字号布好的行盒子。
 */
export function layoutSubstackNode(
  node: FormulaSubstackNode,
  cellBoxes: MeasuredLayoutBox[],
  fontSize: number,
): MeasuredLayoutBox {
  const rowGap = fontSize * SUBSTACK_ROW_GAP_EM;
  const columnWidth = Math.max(0, ...cellBoxes.map((cell) => cell.width));

  let rowTop = 0;
  for (const cell of cellBoxes) {
    cell.x = (columnWidth - cell.width) / 2;
    cell.y = rowTop;
    rowTop += cell.height + rowGap;
  }

  let rowsHeight = (cellBoxes.length - 1) * rowGap;
  for (const cell of cellBoxes) {
    rowsHeight += cell.height;
  }

  return {
    kind: 'substack',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: columnWidth,
    height: rowsHeight,
    ascent: rowsHeight / 2,
    children: cellBoxes,
  };
}
