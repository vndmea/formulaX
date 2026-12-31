import { getAccent, getTextAccent, textAccentGlyph } from '../kernel/accents';
import type { FormulaAccentNode } from '../kernel/types';
import { layoutAccentDecoration } from './decoration';
import { FORMULA_FONT_FAMILY } from './constants';
import { textFamilyOf, type TextStyle } from './text';
import { measureGlyph } from './typography';
import type { FormulaMetrics, MeasuredLayoutBox } from './types';

/**
 * 布局重音节点（accent 族）。baseBox 由调用方按整字号布好，本模块只负责
 * 重音字形的测量与定位。字形为草案拟值（待 QA 参照 KaTeX 核准）：
 *  - 普通重音：字形按整字号固定宽，水平居中于 base 上方。
 *  - 宽体重音（widehat/widetilde）：字形盒宽 = base 宽（draw 用 textLength 拉满）。
 * 重音整体按 Ord 参与自动间距（mathClassOfNode 默认 ord，无需特判）。
 */
export function layoutAccentNode(
  node: FormulaAccentNode,
  baseBox: MeasuredLayoutBox,
  fontSize: number,
  metrics: FormulaMetrics,
  textStyle?: TextStyle,
): MeasuredLayoutBox {
  const accent = getTextAccent(node.command);
  const spec = getAccent(node.command);
  if (spec?.decoration !== undefined) {
    return layoutAccentDecoration(node, { ...spec, decoration: spec.decoration }, baseBox, fontSize);
  }
  const mark = accent ? textAccentGlyph(accent) : spec!.glyph;
  const measured = measureGlyph(metrics, mark, {
    fontSize,
    fontFamily: textStyle?.fontFamily ?? FORMULA_FONT_FAMILY,
    fontStyle: textStyle?.fontStyle ?? 'normal',
    fontWeight: textStyle?.fontWeight,
  }, {
    role: accent ? 'text-accent' : 'accent', command: node.command,
    textFamily: textStyle && textFamilyOf(textStyle),
    sizeLevel: spec?.wide ? 4 : undefined,
  });
  const glyph: MeasuredLayoutBox = {
    kind: 'symbol',
    nodeId: node.id,
    x: 0,
    y: 0,
    ...measured,
    width: spec?.wide ? baseBox.width : measured.width,
    text: mark,
    fontSize,
    fontStyle: textStyle?.fontStyle ?? 'normal',
    fontFamily: textStyle?.fontFamily,
    fontWeight: textStyle?.fontWeight,
    stretch: spec?.wide,
  };
  const box: MeasuredLayoutBox = { kind: 'accent', nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  const gap = fontSize * 0.05; // 草案拟值（待 QA 核准）
  const width = Math.max(baseBox.width, glyph.width);
  glyph.y = 0;
  glyph.x = (width - glyph.width) / 2;
  if (accent || glyph.fontPaint?.run) positionTextAccent(baseBox, glyph, gap, metrics);
  else baseBox.y = glyph.height + gap;
  baseBox.x = (width - baseBox.width) / 2;
  box.width = width;
  box.height = Math.max(baseBox.y + baseBox.height, glyph.y + glyph.height);
  box.ascent = baseBox.y + baseBox.ascent;
  box.children = [glyph, baseBox];
  return box;
}

function inkOf(box: MeasuredLayoutBox, metrics: FormulaMetrics) {
  if (box.fontSize === undefined) return undefined;
  const baked = box.fontPaint?.run?.metrics.ink;
  if (baked) return { top: baked.top * box.fontSize, bottom: baked.bottom * box.fontSize };
  return box.text ? metrics.measureInk?.(box.text, {
    fontSize: box.fontSize,
    fontFamily: box.fontFamily ?? FORMULA_FONT_FAMILY,
    fontStyle: box.fontStyle,
    fontWeight: box.fontWeight,
  }) : undefined;
}

function firstInkY(box: MeasuredLayoutBox, metrics: FormulaMetrics): number {
  const ink = inkOf(box, metrics);
  let top = ink ? (box.fontPaint?.run ? box.fontPaint.baseline : box.textY ?? box.height / 2) + ink.top : Number.POSITIVE_INFINITY;
  for (const child of box.children ?? []) {
    top = Math.min(top, child.y + firstInkY(child, metrics));
  }
  return top;
}

function positionTextAccent(
  base: MeasuredLayoutBox,
  mark: MeasuredLayoutBox,
  gap: number,
  metrics: FormulaMetrics,
): void {
  const ink = inkOf(mark, metrics);
  if (!ink) {
    base.y = gap * 3;
    return;
  }

  mark.height = ink.bottom - ink.top;
  if (mark.fontPaint) mark.fontPaint = { ...mark.fontPaint, baseline: -ink.top };
  else mark.textY = -ink.top;
  const bodyTop = firstInkY(base, metrics);
  if (!Number.isFinite(bodyTop)) return;
  const markTop = bodyTop - gap - mark.height;
  base.y = Math.max(0, -markTop);
  mark.y = Math.max(0, markTop);
}
