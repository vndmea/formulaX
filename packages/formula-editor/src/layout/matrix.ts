import type { FormulaMatrixNode } from '../kernel/types';
import type { FormulaLayoutMark, MeasuredLayoutBox } from './types';

/**
 * 布局矩阵/分段环境。cellBoxes 为按行主序、已按整字号布好的单元格盒
 * （长度 = 行数 × 列数），本函数负责网格几何与定界符标记，返回完整 matrix 盒。
 *
 * 网格：列宽取该列最宽单元格、行高取该行最高单元格；列间距 0.25em、行间距
 * 0.1em，仅存在于相邻行列之间（末行末列之后不加）。单元格按行垂直居中；
 * 除 cases 外同时按列水平居中，cases 各列一律左对齐。matrix 无定界符，
 * pmatrix/bmatrix 两侧伸缩小标记（markWidth = 0.3em），cases 仅左侧花括号。
 */
export function layoutMatrixNode(
  node: FormulaMatrixNode,
  cellBoxes: MeasuredLayoutBox[],
  fontSize: number,
): MeasuredLayoutBox {
  const columns = node.columns;
  const rows = cellBoxes.length / columns;
  const columnGap = fontSize * 0.25;
  const rowGap = fontSize * 0.1;
  const markWidth = fontSize * 0.3;
  const hasLeftMark = node.env === 'pmatrix' || node.env === 'bmatrix' || node.env === 'cases';
  const hasRightMark = node.env === 'pmatrix' || node.env === 'bmatrix';

  const columnWidths: number[] = [];
  for (let column = 0; column < columns; column += 1) {
    let width = 0;
    for (let row = 0; row < rows; row += 1) {
      width = Math.max(width, cellBoxes[row * columns + column].width);
    }
    columnWidths[column] = width;
  }

  const rowHeights: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    let height = 0;
    for (let column = 0; column < columns; column += 1) {
      height = Math.max(height, cellBoxes[row * columns + column].height);
    }
    rowHeights[row] = height;
  }

  // 定位：cell.x = contentX + 前序列宽之和 + 列序 × columnGap + 列内对齐偏移；
  // cell.y = rowTop + 行内垂直居中偏移。rowTop 按 行高 + rowGap 累加。
  const contentX = hasLeftMark ? markWidth : 0;
  let rowTop = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cell = cellBoxes[row * columns + column];
      let x = contentX;
      for (let index = 0; index < column; index += 1) {
        x += columnWidths[index];
      }
      x += column * columnGap;
      if (node.env !== 'cases') {
        x += (columnWidths[column] - cell.width) / 2;
      }
      cell.x = x;
      cell.y = rowTop + (rowHeights[row] - cell.height) / 2;
    }
    rowTop += rowHeights[row] + rowGap;
  }

  let contentWidth = (columns - 1) * columnGap;
  for (let column = 0; column < columns; column += 1) {
    contentWidth += columnWidths[column];
  }
  let rowsHeight = (rows - 1) * rowGap;
  for (let row = 0; row < rows; row += 1) {
    rowsHeight += rowHeights[row];
  }

  const box: MeasuredLayoutBox = {
    kind: 'matrix',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: (hasLeftMark ? markWidth : 0) + contentWidth + (hasRightMark ? markWidth : 0),
    height: rowsHeight,
    ascent: rowsHeight / 2,
    children: cellBoxes,
  };
  const marks = matrixMarks(node.env, box.width, box.height, markWidth);
  if (marks) {
    box.marks = marks;
  }
  return box;
}

/**
 * 按环境生成定界符标记：matrix 无标记；cases 仅左侧花括号；
 * pmatrix/bmatrix 左右各一枚，覆盖整高（y = 0..boxHeight），随网格伸缩。
 */
function matrixMarks(
  env: FormulaMatrixNode['env'],
  boxWidth: number,
  boxHeight: number,
  markWidth: number,
): FormulaLayoutMark[] | undefined {
  if (env === 'matrix') {
    return undefined;
  }
  if (env === 'cases') {
    return [{ role: 'delimiter-open', path: bracePath(0, 0, boxHeight, markWidth) }];
  }
  const open = env === 'bmatrix' ? '[' : '(';
  return [
    { role: 'delimiter-open', path: delimiterPath(open, 0, 0, boxHeight, markWidth, true) },
    { role: 'delimiter-close', path: delimiterPath(open, boxWidth - markWidth, 0, boxHeight, markWidth, false) },
  ];
}

/**
 * 伸缩圆/方括号路径（与 layout.ts 的私有 delimiterPath 同形，参数顺序改为
 * x, y, height, width）。'(' 为二次贝塞尔圆括弧，'[' 为三段折线方括角；
 * left 为真时尖端朝向右侧内容，close 侧（left=false）按同式镜像。
 */
function delimiterPath(open: '(' | '[', x: number, y: number, height: number, width: number, left: boolean): string {
  const outer = x + width * (left ? 0.16 : 0.84);
  const inner = x + width * (left ? 0.84 : 0.16);
  const start = 'M ' + inner + ' ' + (y + 1);
  if (open === '[') {
    return start + ' H ' + outer + ' V ' + (y + height - 1) + ' H ' + inner;
  }
  const control = x + width * (left ? -0.12 : 1.12);
  return start + ' Q ' + control + ' ' + (y + height / 2) + ' ' + inner + ' ' + (y + height - 1);
}

/**
 * cases 左花括号路径：上、下尖端与中部小突起朝右，两段弧向左鼓出，
 * 中部突起为 mid-height 处的水平 notch，整体覆盖 0..height。
 */
function bracePath(x: number, y: number, height: number, width: number): string {
  const top = y + 1;
  const bottom = y + height - 1;
  const mid = y + height / 2;
  const tip = x + width * 0.84;
  const bulge = x + width * 0.16;
  const notchTip = x + width * 0.6;
  const notchBase = x + width * 0.5;
  const half = height * 0.08;
  return (
    'M ' + tip + ' ' + top
    + ' C ' + bulge + ' ' + (y + height * 0.12) + ' ' + bulge + ' ' + (mid - half) + ' ' + notchBase + ' ' + (mid - half)
    + ' L ' + notchTip + ' ' + (mid - half)
    + ' V ' + (mid + half)
    + ' L ' + notchBase + ' ' + (mid + half)
    + ' C ' + bulge + ' ' + (mid + half) + ' ' + bulge + ' ' + (y + height * 0.88) + ' ' + tip + ' ' + bottom
  );
}
