import {
  columnGapEm,
  delimiterSpecOf,
  isCasesFamily,
  MATRIX_RULE_EM,
  outerHskipEm,
  parseColSpec,
  rowGapEm,
  type MatrixDelimiterKind,
} from '../kernel/matrix-env';
import type { FormulaMatrixNode, MatrixAlign } from '../kernel/types';
import type { FormulaLayoutMark, MeasuredLayoutBox } from './types';

/**
 * 布局矩阵/分段环境（批次四 5-P8 扩展）。
 *
 * cellBoxes 为按行主序、已按单元格字号布好的盒子（长度 = 行数 × 列数；smallmatrix
 * 由调用方以 0.7× 字号布好、array 已在 parse 侧按列规格重塑）。本函数负责：
 * - 列宽取该列最宽单元格、行高取该行最高单元格；单元格按行垂直居中，按列对齐档位
 *   水平放置（列对齐：cases 族 l、* 变体取参、array 列规格、余者 c）。
 * - 列间距 = cellFontSize × columnGapEm（cases 首列后 1em postgap、smallmatrix
 *   0.2778em、余 0.25em）。
 * - 行间距 = baseFontSize × rowGapEm × (arraystretch ?? 1)：cases 0.12em、
 *   smallmatrix 0.05em 为族内固定值（用户 \arraystretch 不叠加），余者 0.1em
 *   × 用户 \arraystretch（D4）——R1/R2 裁定，smallmatrix 两值基准不同
 *   （列距随单元格字号、行距随外框 0.1em）。
 * - array 外沿 hskip 0.25em（R4）、横/竖规则线宽 0.04em。
 * - 定界符按 delimiterSpecOf：paren/bracket/brace/bar/doublebar，左右各自镜像。
 * - \hline/\hdashline 行级横线（boundary 0..rows）与 array `|`/`:` 列分隔竖线
 *   作为 mark 输出。
 *
 * baseFontSize 缺省等于 cellFontSize（非 smallmatrix 环境两层一致）。
 */
export function layoutMatrixNode(
  node: FormulaMatrixNode,
  cellBoxes: MeasuredLayoutBox[],
  cellFontSize: number,
  baseFontSize: number = cellFontSize,
): MeasuredLayoutBox {
  const columns = node.columns;
  const rows = cellBoxes.length / columns;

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

  const rowGap = baseFontSize * rowGapEm(node.env) * (node.arraystretch ?? 1);
  const markWidth = baseFontSize * 0.3;
  const outerHskip = baseFontSize * outerHskipEm(node.env);

  const spec = delimiterSpecOf(node.env);
  const leftMarkWidth = spec.left ? markWidth : 0;
  const rightMarkWidth = spec.right ? markWidth : 0;
  const contentX = leftMarkWidth + outerHskip;

  /** 第 index 列之后的间距（px）：cases 首列后 1em、smallmatrix 0.2778em、余 0.25em。 */
  const gapAfter = (index: number): number => cellFontSize * columnGapEm(node.env, index);

  /** 第 column 列左缘相对 contentX 的偏移。 */
  const columnStart = (column: number): number => {
    let x = 0;
    for (let index = 0; index < column; index += 1) {
      x += columnWidths[index] + gapAfter(index);
    }
    return x;
  };

  /** 列对齐档位：cases 族恒 l（左对齐）；* 变体取参覆盖全列；array 逐列按规格；余者 c。 */
  const alignOf = (column: number): MatrixAlign => {
    if (isCasesFamily(node.env)) {
      return 'l';
    }
    if (node.align !== undefined) {
      return node.align;
    }
    if (node.env === 'array' && node.colSpec !== undefined) {
      const parsed = parseColSpec(node.colSpec);
      if (parsed.ok) {
        return parsed.result.aligns[column] ?? 'c';
      }
    }
    return 'c';
  };

  let rowTop = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cell = cellBoxes[row * columns + column];
      const align = alignOf(column);
      let x = contentX + columnStart(column);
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
  let rowsHeight = (rows - 1) * rowGap;
  for (let row = 0; row < rows; row += 1) {
    rowsHeight += rowHeights[row];
  }

  const box: MeasuredLayoutBox = {
    kind: 'matrix',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: leftMarkWidth + outerHskip + contentWidth + outerHskip + rightMarkWidth,
    height: rowsHeight,
    ascent: rowsHeight / 2,
    children: cellBoxes,
  };

  const marks = matrixMarks(node, {
    boxWidth: box.width,
    rowsHeight,
    rowGap,
    rowHeights,
    contentX,
    contentWidth,
    columnWidths,
    columns,
    markWidth,
    baseFontSize,
    cellFontSize,
  });
  if (marks.length > 0) {
    box.marks = marks;
  }
  return box;
}

interface MatrixMarkContext {
  boxWidth: number;
  rowsHeight: number;
  rowGap: number;
  rowHeights: number[];
  contentX: number;
  contentWidth: number;
  columnWidths: number[];
  columns: number;
  markWidth: number;
  baseFontSize: number;
  cellFontSize: number;
}

/** 生成定界符 + 行级横线 + 列分隔竖线全部 mark。 */
function matrixMarks(node: FormulaMatrixNode, ctx: MatrixMarkContext): FormulaLayoutMark[] {
  const marks: FormulaLayoutMark[] = [];
  const spec = delimiterSpecOf(node.env);

  if (spec.left) {
    marks.push({
      role: 'delimiter-open',
      path: delimiterKindPath(spec.left, 0, 0, ctx.rowsHeight, ctx.markWidth, true),
    });
  }
  if (spec.right) {
    marks.push({
      role: 'delimiter-close',
      path: delimiterKindPath(spec.right, ctx.boxWidth - ctx.markWidth, 0, ctx.rowsHeight, ctx.markWidth, false),
    });
  }

  marks.push(...builtLineMarks(node, ctx));
  return marks;
}

/** 行级横线（\hline/\hdashline）与 array 列分隔竖线（`|`/`:`）。 */
function builtLineMarks(node: FormulaMatrixNode, ctx: MatrixMarkContext): FormulaLayoutMark[] {
  const marks: FormulaLayoutMark[] = [];
  const ruleWidth = ctx.baseFontSize * MATRIX_RULE_EM;

  const hlineMark = (kind: 'hline' | 'hdashline', y: number): FormulaLayoutMark => ({
    role: kind,
    path: 'M ' + ctx.contentX + ' ' + y + ' H ' + (ctx.contentX + ctx.contentWidth),
    strokeWidth: ruleWidth,
    ...(kind === 'hdashline' ? { dashed: true } : {}),
  });

  // 行边界 y：i=0 顶沿、i=rows 底沿、中间取相邻行间距中点。
  const boundaryY = (i: number): number => {
    if (i === 0) {
      return 0;
    }
    if (i >= ctx.rowHeights.length) {
      return ctx.rowsHeight;
    }
    let top = 0;
    for (let k = 0; k < i; k += 1) {
      top += ctx.rowHeights[k] + ctx.rowGap;
    }
    return top - ctx.rowGap / 2;
  };

  if (node.hlines) {
    for (let i = 0; i < node.hlines.length; i += 1) {
      for (const kind of node.hlines[i] ?? []) {
        marks.push(hlineMark(kind, boundaryY(i)));
      }
    }
  }

  // array 列分隔竖线（`|` 实线 / `:` 虚线），按 gap 索引决定 x。
  if (node.env === 'array' && node.colSpec !== undefined) {
    const parsed = parseColSpec(node.colSpec);
    if (parsed.ok) {
      const boundaryX = (i: number): number => {
        if (i === 0) {
          return ctx.contentX;
        }
        if (i >= ctx.columns) {
          return ctx.contentX + ctx.contentWidth;
        }
        // 第 i 与 i-1 列之间：列 i-1 左缘 + 其宽 + 该列后间距一半。
        let x = ctx.contentX;
        for (let k = 0; k < i - 1; k += 1) {
          x += ctx.columnWidths[k] + ctx.cellFontSize * columnGapEm(node.env, k);
        }
        x += ctx.columnWidths[i - 1];
        x += (ctx.cellFontSize * columnGapEm(node.env, i - 1)) / 2;
        return x;
      };
      for (const vline of parsed.result.vlines) {
        const x = boundaryX(vline.index);
        marks.push({
          role: vline.dash ? 'vdashline' : 'vline',
          path: 'M ' + x + ' 0 V ' + ctx.rowsHeight,
          strokeWidth: ruleWidth,
          ...(vline.dash ? { dashed: true } : {}),
        });
      }
    }
  }

  return marks;
}

/**
 * 定界符标记路径（按基名 kind）：paren 二次贝塞尔圆括弧、bracket 三段折线方括角、
 * brace 花括号（带中部 notch，左右镜像）、bar 单竖线、doublebar 双竖线。
 * x,y 为槽位左上角，left=true 表示尖端/内侧朝向右侧内容（close 侧镜像）。
 */
function delimiterKindPath(
  kind: MatrixDelimiterKind,
  x: number,
  y: number,
  height: number,
  width: number,
  left: boolean,
): string {
  switch (kind) {
    case 'paren':
      return delimiterPath('(', x, y, height, width, left);
    case 'bracket':
      return delimiterPath('[', x, y, height, width, left);
    case 'brace':
      return bracePath(x, y, height, width, left);
    case 'bar':
      return barPath(x, y, height, width, left);
    case 'doublebar':
      return doublebarPath(x, y, height, width, left);
  }
}

/**
 * 伸缩圆/方括号路径。'(' 为二次贝塞尔圆括弧，'[' 为三段折线方括角；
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
 * 花括号路径：上、下尖端与中部小突起朝内容侧，两段弧向另一侧鼓出，
 * 中部突起为 mid-height 处的水平 notch。left=true 画左花括号（尖端朝右），
 * false 画右花括号（镜像，尖端朝左），整体覆盖 0..height。
 */
function bracePath(x: number, y: number, height: number, width: number, left: boolean): string {
  const top = y + 1;
  const bottom = y + height - 1;
  const mid = y + height / 2;
  const tip = x + width * (left ? 0.84 : 0.16);
  const bulge = x + width * (left ? 0.16 : 0.84);
  const notchTip = x + width * (left ? 0.6 : 0.4);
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

/** 单竖线定界符（vmatrix `|`）：紧邻内容一侧的竖直段。 */
function barPath(x: number, y: number, height: number, width: number, left: boolean): string {
  const inner = x + width * (left ? 0.84 : 0.16);
  return 'M ' + inner + ' ' + (y + 1) + ' V ' + (y + height - 1);
}

/** 双竖线定界符（Vmatrix ‖）：两条竖直段，紧邻内容一侧 + 稍外侧一条。 */
function doublebarPath(x: number, y: number, height: number, width: number, left: boolean): string {
  const inner = x + width * (left ? 0.84 : 0.16);
  const outer = x + width * (left ? 0.68 : 0.32);
  return 'M ' + inner + ' ' + (y + 1) + ' V ' + (y + height - 1)
    + ' M ' + outer + ' ' + (y + 1) + ' V ' + (y + height - 1);
}