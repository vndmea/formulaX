import {
  ALIGN_INNER_GAP_EM,
  ALIGN_PAIR_GAP_EM,
  ALIGNAT_GAP_EM,
  MULTILINE_ROW_GAP_EM,
  SUBSTACK_ROW_GAP_EM,
  isCenteredEnv,
} from '../kernel/multiline-env';
import type { FormulaMultilineNode, FormulaSubstackNode } from '../kernel/types';
import type { MeasuredLayoutBox } from './types';

/**
 * 布局多行对齐节点（批次四第二包 5-P9）。
 *
 * 与 matrix 分叉的对齐语义：`&` 切换对齐单元格（非网格列），行参差合法。
 * - 列数：alignedat = 2×pairs 钉死；其余 = 行内单元数最大值（至少 1）。
 * - 列对齐：gather 系单列居中 c；对齐模式（aligned/alignedat/split）列 0=r、1=l 交替。
 * - 列距（em × 字号）：对齐模式对间（l→下一 r）1em、对内（r→l）0em；
 *   alignedat 全 0em（裁定 2）。
 * - 行距 0.25em × (arraystretch ?? 1)（AMS 多行族，与矩阵 0.1em 基准分叉口径；
 *   用户 \arraystretch 按 D4 缩放）。
 *
 * rowBoxes 为按 rows 同构的已布好格子（行主序，参差），整体无定界符、无标记。
 */
export function layoutMultilineNode(
  node: FormulaMultilineNode,
  rowBoxes: MeasuredLayoutBox[][],
  fontSize: number,
): MeasuredLayoutBox {
  const columns = node.pairs !== undefined
    ? node.pairs * 2
    : Math.max(1, ...rowBoxes.map((rowCells) => rowCells.length));
  const centered = isCenteredEnv(node.env);
  const isAlignedat = node.env === 'alignedat';

  const columnWidths: number[] = new Array(columns).fill(0);
  for (const row of rowBoxes) {
    for (let column = 0; column < row.length; column += 1) {
      columnWidths[column] = Math.max(columnWidths[column], row[column].width);
    }
  }
  const rowHeights = rowBoxes.map((row) => Math.max(0, ...row.map((cell) => cell.height)));

  const rowGap = fontSize * MULTILINE_ROW_GAP_EM * (node.arraystretch ?? 1);

  const alignOf = (column: number): 'l' | 'c' | 'r' => (centered ? 'c' : column % 2 === 0 ? 'r' : 'l');

  /** 第 column 列之后的间距：对齐模式对内 0em（偶→奇）、对间 1em（奇→偶）；alignat 全 0em。 */
  const gapAfter = (column: number): number => {
    if (isAlignedat) {
      return fontSize * ALIGNAT_GAP_EM;
    }
    if (centered) {
      return 0;
    }
    return fontSize * (column % 2 === 0 ? ALIGN_INNER_GAP_EM : ALIGN_PAIR_GAP_EM);
  };

  const columnStart = (column: number): number => {
    let x = 0;
    for (let index = 0; index < column; index += 1) {
      x += columnWidths[index] + gapAfter(index);
    }
    return x;
  };

  let rowTop = 0;
  for (let row = 0; row < rowBoxes.length; row += 1) {
    for (let column = 0; column < rowBoxes[row].length; column += 1) {
      const cell = rowBoxes[row][column];
      const align = alignOf(column);
      let x = columnStart(column);
      if (align === 'c') {
        x += (columnWidths[column] - cell.width) / 2;
      } else if (align === 'r') {
        x += columnWidths[column] - cell.width;
      }
      cell.x = x;
      cell.y = rowTop + (rowHeights[row] - cell.height) / 2;
    }
    rowTop += rowHeights[row] + rowGap;
  }

  let contentWidth = 0;
  for (let column = 0; column < columns; column += 1) {
    contentWidth += columnWidths[column] + (column < columns - 1 ? gapAfter(column) : 0);
  }
  let rowsHeight = (rowBoxes.length - 1) * rowGap;
  for (const height of rowHeights) {
    rowsHeight += height;
  }

  return {
    kind: 'multiline',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: contentWidth,
    height: rowsHeight,
    ascent: rowsHeight / 2,
    children: rowBoxes.flat(),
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