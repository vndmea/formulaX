import { getBigOperator } from '../kernel/symbols';
import type { OperatorLimitsMode } from '../kernel/symbols';
import type { FormulaOperatorNode } from '../kernel/types';
import { FORMULA_FONT_FAMILY } from './layout';
import type { FormulaMetrics, MeasuredLayoutBox } from './types';

/**
 * 布局大运算符节点。subBox/supBox 由调用方按 0.68 倍字号布好（可为 undefined），
 * 本函数负责字形盒的测量与全部定位，返回完整 operator 盒。
 */
export function layoutOperatorNode(
  node: FormulaOperatorNode,
  subBox: MeasuredLayoutBox | undefined,
  supBox: MeasuredLayoutBox | undefined,
  fontSize: number,
  metrics: FormulaMetrics,
): MeasuredLayoutBox {
  const spec = getBigOperator(node.command)!;
  const glyphFontSize = fontSize * spec.glyphScale;
  const measured = metrics.measureText(spec.glyph, {
    fontSize: glyphFontSize,
    fontFamily: FORMULA_FONT_FAMILY,
    fontStyle: 'normal',
  });
  const glyph: MeasuredLayoutBox = {
    kind: 'symbol',
    nodeId: node.id,
    x: 0,
    y: 0,
    width: measured.width,
    height: measured.height,
    ascent: measured.height / 2,
    text: spec.glyph,
    fontSize: glyphFontSize,
    fontStyle: 'normal',
  };
  const box: MeasuredLayoutBox = { kind: 'operator', nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  // 显式 \limits/\nolimits 后缀覆盖默认限位模式（EDITOR-008）：
  // \limits → under-over（上下堆叠）、\nolimits → sub-sup（右侧）。
  const effectiveMode: OperatorLimitsMode = node.limits === 'nolimits' ? 'sub-sup'
    : node.limits === 'limits' ? 'under-over'
    : spec.limitsMode;
  // \lim 仅有下限位：即使调用方传入 supBox 也按缺席处理。
  const upperBox = effectiveMode === 'under' ? undefined : supBox;

  if (effectiveMode === 'sub-sup') {
    // 积分类：限位按上下标规则放在字形右侧，字形坐底于基线。
    const gap = fontSize * 0.07;
    glyph.y = 0;
    if (upperBox) {
      upperBox.x = glyph.width + gap;
      upperBox.y = Math.max(0, glyph.ascent - gap - upperBox.height);
    }
    if (subBox) {
      subBox.x = glyph.width + gap;
      subBox.y = glyph.ascent + gap;
    }
    box.width = glyph.width + gap + Math.max(subBox?.width ?? 0, upperBox?.width ?? 0);
    box.height = Math.max(
      glyph.height,
      subBox ? subBox.y + subBox.height : 0,
      upperBox ? upperBox.y + upperBox.height : 0,
    );
    box.ascent = glyph.ascent;
  } else {
    // 求和求积类与 \lim 同一堆叠：上限 → 字形 → 下限，各项水平居中。
    const vgap = fontSize * 0.1;
    glyph.y = upperBox ? upperBox.height + vgap : 0;
    if (upperBox) {
      upperBox.y = 0;
    }
    if (subBox) {
      subBox.y = glyph.y + glyph.height + vgap;
    }
    box.width = Math.max(glyph.width, subBox?.width ?? 0, upperBox?.width ?? 0);
    for (const item of [glyph, subBox, upperBox]) {
      if (item) {
        item.x = (box.width - item.width) / 2;
      }
    }
    box.height = subBox ? subBox.y + subBox.height : glyph.y + glyph.height;
    box.ascent = glyph.y + glyph.height / 2;
  }

  const children: MeasuredLayoutBox[] = [glyph];
  if (subBox) {
    children.push(subBox);
  }
  if (upperBox) {
    children.push(upperBox);
  }
  box.children = children;
  return box;
}
