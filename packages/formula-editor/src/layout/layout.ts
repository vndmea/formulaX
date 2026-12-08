import type { FormulaDoc, FormulaNode, FormulaRow } from '../kernel/types';
import type {
  FormulaLayout,
  FormulaLayoutBox,
  FormulaLayoutOptions,
  FormulaMetrics,
  FormulaPlaceholderRole,
} from './types';

export const FORMULA_FONT_FAMILY = 'Cambria, Georgia, "Times New Roman", serif';
export const DEFAULT_FONT_SIZE = 32;

interface NodeBoxMetrics {
  width: number;
  height: number;
  ascent: number;
  descent: number;
}

export function layoutFormula(
  doc: FormulaDoc,
  metrics: FormulaMetrics,
  options: FormulaLayoutOptions = {},
): FormulaLayout {
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const root = layoutRow(doc.root, 0, 0, 'root', fontSize, metrics);
  return { root, width: root.width, height: root.height };
}

function layoutRow(
  row: FormulaRow,
  x: number,
  y: number,
  role: FormulaPlaceholderRole,
  fontSize: number,
  metrics: FormulaMetrics,
): FormulaLayoutBox {
  const rowMetrics = measureRow(row, role, fontSize, metrics);
  const children: FormulaLayoutBox[] = [];
  let cursorX = x;
  for (const child of row.children) {
    const childMetrics = measureNode(child, fontSize, metrics);
    const childY = y + (rowMetrics.ascent - childMetrics.ascent);
    if (child.type === 'symbol') {
      children.push({
        kind: 'symbol',
        nodeId: child.id,
        x: cursorX,
        y: childY,
        width: childMetrics.width,
        height: childMetrics.height,
        text: child.value,
      });
    } else {
      children.push(layoutFraction(child, cursorX, childY, fontSize, metrics));
    }
    cursorX += childMetrics.width;
  }
  if (row.children.length === 0) {
    children.push({
      kind: 'placeholder',
      nodeId: row.id,
      x,
      y,
      width: rowMetrics.width,
      height: rowMetrics.height,
      placeholderRole: role,
    });
  }
  return {
    kind: 'row',
    nodeId: row.id,
    x,
    y,
    width: rowMetrics.width,
    height: rowMetrics.height,
    children,
  };
}

function layoutFraction(
  fraction: Extract<FormulaNode, { type: 'frac' }>,
  x: number,
  y: number,
  fontSize: number,
  metrics: FormulaMetrics,
): FormulaLayoutBox {
  const fractionMetrics = measureFraction(fraction, fontSize, metrics);
  const numeratorMetrics = measureRow(fraction.numerator, 'numerator', fontSize, metrics);
  const denominatorMetrics = measureRow(fraction.denominator, 'denominator', fontSize, metrics);
  const numeratorX = x + (fractionMetrics.width - numeratorMetrics.width) / 2;
  const denominatorX = x + (fractionMetrics.width - denominatorMetrics.width) / 2;
  const ruleY = y + numeratorMetrics.height + fontSize * 0.3;
  const denominatorY = ruleY + 1 + fontSize * 0.3;
  const numeratorBox = layoutRow(fraction.numerator, numeratorX, y, 'numerator', fontSize, metrics);
  const denominatorBox = layoutRow(
    fraction.denominator,
    denominatorX,
    denominatorY,
    'denominator',
    fontSize,
    metrics,
  );
  return {
    kind: 'frac',
    nodeId: fraction.id,
    x,
    y,
    width: fractionMetrics.width,
    height: fractionMetrics.height,
    ruleY,
    children: [numeratorBox, denominatorBox],
  };
}

function measureNode(node: FormulaNode, fontSize: number, metrics: FormulaMetrics): NodeBoxMetrics {
  if (node.type === 'symbol') {
    const measured = metrics.measureText(node.value, {
      fontSize,
      fontFamily: FORMULA_FONT_FAMILY,
    });
    return {
      width: measured.width,
      height: measured.height,
      ascent: measured.height / 2,
      descent: measured.height / 2,
    };
  }
  return measureFraction(node, fontSize, metrics);
}

function measureFraction(
  fraction: Extract<FormulaNode, { type: 'frac' }>,
  fontSize: number,
  metrics: FormulaMetrics,
): NodeBoxMetrics {
  const numerator = measureRow(fraction.numerator, 'numerator', fontSize, metrics);
  const denominator = measureRow(fraction.denominator, 'denominator', fontSize, metrics);
  const width = Math.max(numerator.width, denominator.width) + fontSize * 0.5;
  const ruleOffset = numerator.height + fontSize * 0.3;
  const denominatorOffset = ruleOffset + 1 + fontSize * 0.3;
  const height = denominatorOffset + denominator.height;
  const ascent = ruleOffset + 0.5;
  return { width, height, ascent, descent: height - ascent };
}

function measureRow(
  row: FormulaRow,
  role: FormulaPlaceholderRole,
  fontSize: number,
  metrics: FormulaMetrics,
): NodeBoxMetrics {
  if (row.children.length === 0) {
    const width = role === 'root' ? fontSize * 2.5 : fontSize * 0.875;
    const height = fontSize * 1.25;
    return { width, height, ascent: height / 2, descent: height / 2 };
  }
  let width = 0;
  let ascent = 0;
  let descent = 0;
  for (const child of row.children) {
    const childMetrics = measureNode(child, fontSize, metrics);
    width += childMetrics.width;
    ascent = Math.max(ascent, childMetrics.ascent);
    descent = Math.max(descent, childMetrics.descent);
  }
  if (ascent === 0) {
    ascent = fontSize * 0.75;
  }
  return { width, height: ascent + descent, ascent, descent };
}
