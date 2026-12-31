import { getTextAccent, hasGeometricDecoration } from '../kernel/accents';
import { isLiteralPrime } from '../kernel/nodes';
import type { FormulaNode, MathFontFamily } from '../kernel/types';
import { layoutAccentNode } from './accent';
import { FORMULA_FONT_FAMILY } from './constants';
import type { MeasureRow, MeasuredBox } from './context';
import { forScript, type DeclarationStyle } from './declarations';
import { resolveFunctionFont, resolveSymbolGlyph } from './font';
import { layoutOperatorNode, placeOperatorLimits, placeSideScripts } from './operators';
import { layoutOverUnderNode } from './overunder';
import { isLowEllipsisCommand, isRaisedColon, leftMathClassOfNode } from './spacing';
import { textFamilyOf, type TextStyle } from './text';
import { measureGlyph } from './typography';
import type { FormulaMetrics, FormulaMetricsStyle } from './types';

export function layoutSymbol(
  node: Extract<FormulaNode, { type: 'symbol' }>,
  box: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
  textStyle: TextStyle | undefined,
  mathFamily: MathFontFamily | undefined,
  next: FormulaNode | undefined,
  displayMode: boolean,
  scriptStyle: boolean,
): MeasuredBox {
  // 文本模式：字符按文本样式（字体族/字重/体式）度量，正体默认（与数学模式
  // 变量的斜体区分）。每字符一个盒子，供 svg 命中/光标按字符几何定位。
  if (textStyle) {
    const text = measureGlyph(metrics, node.value, {
      fontSize,
      fontFamily: textStyle.fontFamily,
      fontStyle: textStyle.fontStyle,
      fontWeight: textStyle.fontWeight,
    }, { role: 'text', command: node.command, textFamily: textFamilyOf(textStyle), displayMode });
    return {
      ...box, ...text,
      text: node.value,
      fontSize,
      fontStyle: textStyle.fontStyle,
      fontFamily: textStyle.fontFamily,
      fontWeight: textStyle.fontWeight,
    };
  }
  // 数学模式：数学字族语境（mathFamily）逐后代传播，符号字形在此解析
  // （Unicode 映射 / 系统栈覆盖 / 自然体式）后按解析结果度量与绘制。
  const resolved = resolveSymbolGlyph(node, mathFamily);
  const command = node.command;
  const raisedColon = isRaisedColon(command);
  const upright = raisedColon || isLowEllipsisCommand(command) || command === 'vdots'
    || command === 'bmod' || command === 'lq' || command === 'rq' || command === 'colon' || command === 'char'
    || (command === undefined && node.value === ':');
  const glyph = command === 'dots' && usesCenteredEllipsis(next) ? '\u22EF' // U+22EF MIDLINE HORIZONTAL ELLIPSIS
    : command === 'char' ? node.value : resolved.glyph;
  const style = {
    fontSize,
    fontFamily: resolved.fontFamily ?? FORMULA_FONT_FAMILY,
    fontStyle: upright ? 'normal' as const : resolved.fontStyle,
    fontWeight: resolved.fontWeight,
  };
  const glyphBox = {
    ...box, text: glyph, fontSize, fontStyle: style.fontStyle,
    ...(resolved.fontFamily !== undefined ? { fontFamily: resolved.fontFamily } : {}),
    ...(resolved.fontWeight !== undefined ? { fontWeight: resolved.fontWeight } : {}),
  };
  if (raisedColon) return { ...glyphBox, ...measureRaisedColon(glyph, style, metrics) };

  const measured = measureGlyph(metrics, glyph, style, {
    role: 'math-symbol', command, mathFamily, displayMode: displayMode && !scriptStyle,
    text: glyph === resolved.glyph ? node.value : glyph,
  });
  const naturalAscent = measured.ascent;
  const ascent = command === 'vdots' ? Math.max(naturalAscent, 1.5 * fontSize) : naturalAscent;
  const padding = command === 'bmod' ? fontSize * (scriptStyle ? 5 : 1) / 18 : 0;
  return {
    ...glyphBox,
    width: measured.width + padding * 2,
    height: ascent + measured.height - naturalAscent,
    ascent,
    ...(measured.fontPaint && { fontPaint: { ...measured.fontPaint, baseline: ascent } }),
    ...(command === 'vdots' ? { textY: ascent } : {}),
  };
}

export function layoutFunction(
  node: Extract<FormulaNode, { type: 'function' }>,
  box: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
  mathFamily: MathFontFamily | undefined,
  displayMode: boolean,
  scriptStyle: boolean,
): MeasuredBox {
  // 函数原子：正体、整字号、以函数名为文本的单文字原子。
  // 数学字族语境覆盖字体族/字重（函数名恒正体，不随 \mathit 斜体）。
  const resolved = resolveFunctionFont(mathFamily);
  const text = measureGlyph(metrics, node.name, {
    fontSize,
    fontFamily: resolved.fontFamily ?? FORMULA_FONT_FAMILY,
    fontStyle: 'normal',
    fontWeight: resolved.fontWeight,
  }, { role: 'function', command: node.name, mathFamily, displayMode: displayMode && !scriptStyle });
  return {
    ...box, ...text,
    text: node.name,
    fontSize,
    fontStyle: 'normal',
    ...(resolved.fontFamily !== undefined ? { fontFamily: resolved.fontFamily } : {}),
    ...(resolved.fontWeight !== undefined ? { fontWeight: resolved.fontWeight } : {}),
  };
}

export function layoutOperator(
  layoutRow: MeasureRow,
  node: Extract<FormulaNode, { type: 'operator' | 'customOperator' }>,
  box: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  mathFamily: MathFontFamily | undefined,
  innerMiddleHeight: number | undefined,
  activeStyle: DeclarationStyle | undefined,
  displayMode: boolean,
  scriptStyle: boolean,
): MeasuredBox {
  // 限位按上下标字号规则布好，字形与定位由 operators 模块完成。
  const limitStyle = forScript(activeStyle);
  const subBox = node.sub ? layoutRow(
    node.sub, 'sub', fontSize * 0.68, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily,
    false, innerMiddleHeight, true, false, displayMode, limitStyle,
  ).box : undefined;
  const supBox = node.sup ? layoutRow(
    node.sup, 'sup', fontSize * 0.68, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily,
    false, innerMiddleHeight, true, false, displayMode, limitStyle,
  ).box : undefined;
  if (node.type === 'operator') return layoutOperatorNode(node, subBox, supBox, fontSize, metrics, activeStyle?.style, displayMode && !scriptStyle);
  const nameStyle: TextStyle | undefined = node.command === 'mathop'
    ? undefined
    : { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' };
  const body = layoutRow(
    node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, nameStyle, mathFamily,
    false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle,
  ).box;
  if (!subBox && !supBox) {
    return { ...box, children: [body], width: body.width, height: body.height, ascent: body.ascent };
  }
  const stacked = node.limits === 'limits'
    || (node.limits === undefined && node.command !== 'mathop' && displayMode && !scriptStyle);
  box.children = [body];
  if (subBox) box.children.push(subBox);
  if (supBox) box.children.push(supBox);
  if (stacked) {
    placeOperatorLimits(box, body, subBox, supBox, fontSize);
  } else {
    placeSideScripts(box, body, subBox, supBox, fontSize);
  }
  return box;
}

export function layoutAccent(
  layoutRow: MeasureRow,
  node: Extract<FormulaNode, { type: 'accent' }>,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  textStyle: TextStyle | undefined,
  mathFamily: MathFontFamily | undefined,
  innerMiddleHeight: number | undefined,
  activeStyle: DeclarationStyle | undefined,
  displayMode: boolean,
  scriptStyle: boolean,
  readonlyLayout: boolean,
): MeasuredBox {
  // 重音：base 整字号布好，字形与定位由 accent 模块完成（宽体字形随 base 拉满）。
  const accent = getTextAccent(node.command);
  const accentStyle = accent ? textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const } : undefined;
  const baseBox = layoutRow(node.base, 'base', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, accentStyle, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box;
  collapseReadonlyDecorationPlaceholder(node, baseBox, readonlyLayout);
  return layoutAccentNode(node, baseBox, fontSize, metrics, accentStyle);
}

export function layoutOverUnder(
  layoutRow: MeasureRow,
  node: Extract<FormulaNode, { type: 'overunder' }>,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  textStyle: TextStyle | undefined,
  mathFamily: MathFontFamily | undefined,
  innerMiddleHeight: number | undefined,
  activeStyle: DeclarationStyle | undefined,
  displayMode: boolean,
  scriptStyle: boolean,
  readonlyLayout: boolean,
): MeasuredBox {
  // over/under：base 整字号、注记槽 0.68 倍字号布好，定位由 overunder 模块完成。
  const baseStyle = node.command === 'underbar'
    ? textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const }
    : undefined;
  const baseBox = layoutRow(node.base, 'base', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, baseStyle, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box;
  collapseReadonlyDecorationPlaceholder(node, baseBox, readonlyLayout);
  const noteBox = node.note
    ? layoutRow(node.note, 'note', fontSize * 0.68, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false, innerMiddleHeight, true, false, displayMode, forScript(activeStyle)).box
    : undefined;
  return layoutOverUnderNode(node, baseBox, noteBox, fontSize, metrics);
}

export function layoutScripts(
  node: Extract<FormulaNode, { type: 'scripts' }>,
  box: MeasuredBox,
  slots: readonly MeasuredBox[],
  fontSize: number,
): void {
  const base = slots[0];
  if (node.base.children.length === 0 && (node.explicitEmptyBase || isLiteralPrime(node.sup?.children[0]))) {
    base.width = 0;
    base.children = [];
  }
  const sub = node.sub ? slots[1] : undefined;
  const sup = node.sup ? slots.at(-1) : undefined;
  placeSideScripts(box, base, sub, sup, fontSize);
}

function usesCenteredEllipsis(next: FormulaNode | undefined): boolean {
  if (next === undefined) return false;
  const mathClass = leftMathClassOfNode(next);
  return next.type === 'operator' || mathClass === 'bin' || mathClass === 'rel';
}

function measureRaisedColon(
  text: string,
  style: FormulaMetricsStyle,
  metrics: FormulaMetrics,
): Pick<MeasuredBox, 'width' | 'height' | 'ascent' | 'glyphs'> {
  const rise = style.fontSize * 0.0347;
  let width = 0;
  let ascent = 0;
  let descent = 0;
  const glyphs = Array.from(text, (glyph, index) => {
    const measured = measureGlyph(metrics, glyph, style, { role: 'math-symbol' });
    const raise = glyph === ':' ? rise : 0;
    if (index > 0) width -= style.fontSize * (index === 1 ? 1.2 : 0.9) / 18;
    const x = width + measured.width / 2;
    width += measured.width;
    ascent = Math.max(ascent, measured.ascent + raise);
    descent = Math.max(descent, measured.height - measured.ascent - raise);
    return {
      text: glyph, x, y: -raise,
      ...(measured.fontPaint && { fontPaint: { ...measured.fontPaint, baseline: 0 } }),
    };
  });
  return {
    width, height: ascent + descent, ascent,
    glyphs: glyphs.map((part) => ({ ...part, y: part.y + ascent })),
  };
}

function collapseReadonlyDecorationPlaceholder(node: FormulaNode, baseBox: MeasuredBox, readonlyLayout: boolean): void {
  if (!readonlyLayout || !baseBox.children?.some((child) => child.kind === 'placeholder')) return;
  if (!hasGeometricDecoration(node) && !(node.type === 'accent' && getTextAccent(node.command))) return;
  baseBox.width = 0;
  baseBox.children = baseBox.children.filter((child) => child.kind !== 'placeholder');
}

export function layoutLabelGlyph(text: string, nodeId: string, fontSize: number, metrics: FormulaMetrics): MeasuredBox {
  const style = { fontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
  const dimension = measureGlyph(metrics, text, style, { role: 'label' });
  return { kind: 'symbol', nodeId, x: 0, y: 0, ...dimension, text, ...style };
}
