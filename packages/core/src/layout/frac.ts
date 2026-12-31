import { fractionRuleWidth } from '../kernel/fraction';
import { getChildRows } from '../kernel/nodes';
import type { FormulaFractionNode, FormulaFractionVariant, MathFontFamily } from '../kernel/types';
import type { MeasureRow, MeasuredBox } from './context';
import { forFraction, withStyle, type DeclarationStyle, type MathStyle } from './declarations';
import { fractionDelimiter } from './delims';
import type { FormulaLayoutMark, FormulaMetrics } from './types';

/** \tfrac 文本档分子分母字号比例（display 档 1.0×）。 */
export const FRAC_TEXT_SCALE = 0.7;

const EXPLICIT_FRACTION_STYLES: Readonly<Record<'0' | '1' | '2' | '3', MathStyle>> = {
  0: 'display',
  1: 'text',
  2: 'script',
  3: 'scriptscript',
};

export function fractionStyle(node: FormulaFractionNode, style: DeclarationStyle | undefined): DeclarationStyle | undefined {
  if (!style) return undefined;
  const variant = node.variant;
  if (variant?.command === 'dbinom' || variant?.command === 'cfrac') return withStyle(style, 'display');
  if (variant?.command === 'tbinom') return withStyle(style, 'text');
  if (variant?.command === 'genfrac' && variant.style !== undefined) {
    return withStyle(style, EXPLICIT_FRACTION_STYLES[variant.style]);
  }
  return node.style ? withStyle(style, node.style) : style;
}

export function layoutFractionVariant(
  layoutRow: MeasureRow,
  node: FormulaFractionNode,
  variant: FormulaFractionVariant,
  box: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  mathFamily: MathFontFamily | undefined,
  innerMiddleHeight: number | undefined,
  scriptStyle: boolean,
  displayMode: boolean,
  activeStyle: DeclarationStyle | undefined,
): MeasuredBox {
  const style = variant.command === 'genfrac' ? variant.style : undefined;
  const forceDisplay = variant.command === 'cfrac' || variant.command === 'dbinom' || style === '0';
  const forceText = variant.command === 'tbinom' || style === '1';
  const forceScript = style === '2' || style === '3';
  const scale = forceDisplay ? 1
    : forceScript ? 0.5
    : forceText || !displayMode || scriptStyle ? FRAC_TEXT_SCALE : 1;
  const tight = forceScript || (scriptStyle && !forceDisplay && !forceText);
  box.children = getChildRows(node).map(({ row, role }) => layoutRow(
    row, role, fontSize * scale, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily,
    false, innerMiddleHeight, tight, false, forceDisplay, forFraction(activeStyle),
  ).box);
  return layoutGeneralFraction(box, variant, fontSize, rootFontSize, metrics);
}

export function layoutFraction(
  box: MeasuredBox,
  [numerator, denominator]: readonly MeasuredBox[],
  fontSize: number,
): void {
  box.width = Math.max(numerator.width, denominator.width) + fontSize * 0.5;
  box.ruleY = numerator.height + fontSize * 0.3;
  numerator.x = (box.width - numerator.width) / 2;
  denominator.x = (box.width - denominator.width) / 2;
  denominator.y = box.ruleY + 1 + fontSize * 0.3;
  box.height = denominator.y + denominator.height;
  box.ascent = box.ruleY + 0.5;
}

export function layoutRadical(
  box: MeasuredBox,
  index: MeasuredBox | undefined,
  body: MeasuredBox,
  fontSize: number,
): void {
  const signWidth = fontSize * 0.55;
  const lineY = index ? Math.max(fontSize * 0.1, index.height - fontSize * 0.12) : fontSize * 0.1;
  const signX = index ? Math.max(0, index.width - signWidth * 0.45) : 0;
  body.x = signX + signWidth;
  body.y = lineY + fontSize * 0.13;
  box.width = body.x + body.width + fontSize * 0.1;
  box.ascent = body.y + body.ascent;
  box.height = body.y + body.height;
  const knee = signX + signWidth * 0.43;
  const path = 'M ' + signX + ' ' + (body.y + body.height * 0.65)
    + ' L ' + (signX + signWidth * 0.2) + ' ' + (body.y + body.height * 0.56)
    + ' L ' + knee + ' ' + (box.height - 1)
    + ' L ' + body.x + ' ' + lineY + ' H ' + box.width;
  box.marks = [{ role: 'radical-sign', path }];
}

function layoutGeneralFraction(
  box: MeasuredBox,
  variant: FormulaFractionVariant,
  fontSize: number,
  rootFontSize: number,
  metrics: FormulaMetrics,
): MeasuredBox {
  const [numerator, denominator] = box.children!;
  const { open, close, ruleWidth } = fractionDecoration(variant, fontSize, rootFontSize);
  const padding = fontSize * 0.25;
  const gap = fontSize * 0.30;
  const bodyWidth = Math.max(numerator.width, denominator.width) + padding * 2;
  const alignment = variant.command === 'cfrac' ? variant.alignment : undefined;
  const numeratorAscent = variant.command === 'cfrac'
    ? Math.max(numerator.ascent, fontSize * 0.85) : numerator.ascent;
  const numeratorDescent = variant.command === 'cfrac'
    ? Math.max(numerator.height - numerator.ascent, fontSize * 0.35) : numerator.height - numerator.ascent;
  numerator.y = numeratorAscent - numerator.ascent;
  const ruleCenter = numeratorAscent + numeratorDescent + gap + ruleWidth / 2;
  denominator.y = ruleCenter + ruleWidth / 2 + gap;
  const bodyHeight = denominator.y + denominator.height;
  const targetHeight = bodyHeight + fontSize * 0.2;
  const left = fractionDelimiter(open, true, fontSize, targetHeight, metrics);
  const right = fractionDelimiter(close, false, fontSize, targetHeight, metrics);
  const halfDelimiter = Math.max(left?.height ?? 0, right?.height ?? 0) / 2;
  const bodyCenter = bodyHeight / 2;
  const top = Math.max(0, halfDelimiter - bodyCenter);
  const leftWidth = left?.width ?? 0;
  const center = bodyCenter + top;
  numerator.x = leftWidth + (alignment === 'l' ? padding
    : alignment === 'r' ? bodyWidth - padding - numerator.width : (bodyWidth - numerator.width) / 2);
  denominator.x = leftWidth + (bodyWidth - denominator.width) / 2;
  numerator.y += top;
  denominator.y += top;
  box.width = leftWidth + bodyWidth + (right?.width ?? 0);
  box.height = Math.max(bodyHeight + top, center + halfDelimiter);
  box.ascent = ruleCenter + top;
  const marks: FormulaLayoutMark[] = [];
  if (left) marks.push(left.mark(0, center));
  if (right) marks.push(right.mark(leftWidth + bodyWidth, center));
  if (ruleWidth > 0) {
    marks.push({
      role: 'frac-rule',
      path: 'M ' + leftWidth + ' ' + box.ascent + ' H ' + (leftWidth + bodyWidth),
      strokeWidth: ruleWidth,
    });
  }
  if (marks.length) box.marks = marks;
  return box;
}

function fractionDecoration(variant: FormulaFractionVariant, fontSize: number, rootFontSize: number): {
  open?: string; close?: string; ruleWidth: number;
} {
  switch (variant.command) {
    case 'binom':
    case 'dbinom':
    case 'tbinom':
    case 'choose':
      return { open: '(', close: ')', ruleWidth: 0 };
    case 'brace':
      return { open: '\\{', close: '\\}', ruleWidth: 0 };
    case 'brack':
      return { open: '[', close: ']', ruleWidth: 0 };
    case 'atop':
      return { ruleWidth: 0 };
    case 'above':
      return { ruleWidth: fractionRuleWidth(variant.length, rootFontSize, fontSize) };
    case 'genfrac':
      return {
        open: variant.open, close: variant.close,
        ruleWidth: variant.length ? fractionRuleWidth(variant.length, rootFontSize, fontSize) : 1,
      };
    default:
      return { ruleWidth: 1 };
  }
}
