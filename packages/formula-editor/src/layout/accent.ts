import { getAccent } from '../kernel/accents';
import type { FormulaAccentNode } from '../kernel/types';
import { layoutAccentDecoration } from './decoration';
import { FORMULA_FONT_FAMILY } from './layout';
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
): MeasuredLayoutBox {
  const spec = getAccent(node.command)!;
  if (spec.decoration !== undefined) {
    return layoutAccentDecoration(node, spec.decoration, baseBox, fontSize);
  }
  const measured = metrics.measureText(spec.glyph, {
    fontSize,
    fontFamily: FORMULA_FONT_FAMILY,
    fontStyle: 'normal',
  });
  const glyph: MeasuredLayoutBox = {
    kind: 'symbol',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: spec.wide ? baseBox.width : measured.width,
    height: measured.height,
    ascent: measured.height / 2,
    text: spec.glyph,
    fontSize,
    fontStyle: 'normal',
    stretch: spec.wide,
  };
  const box: MeasuredLayoutBox = { kind: 'accent', nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  const gap = fontSize * 0.05; // 草案拟值（待 QA 核准）
  const width = Math.max(baseBox.width, glyph.width);
  glyph.y = 0;
  glyph.x = (width - glyph.width) / 2;
  baseBox.y = glyph.height + gap;
  baseBox.x = (width - baseBox.width) / 2;
  box.width = width;
  box.height = baseBox.y + baseBox.height;
  box.ascent = baseBox.y + baseBox.ascent;
  box.children = [glyph, baseBox];
  return box;
}
