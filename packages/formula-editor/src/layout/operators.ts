import { getBigOperator } from '../kernel/symbols';
import type { OperatorLimitsMode } from '../kernel/symbols';
import type { FormulaOperatorNode } from '../kernel/types';
import { FORMULA_FONT_FAMILY } from './constants';
import { clampFontSize } from './declarations';
import type { MathStyle } from './declarations';
import { measureGlyph } from './typography';
import type { FormulaMetrics, FormulaLayoutMark, MeasuredLayoutBox } from './types';

/** Position editable side scripts with the regular script geometry. */
export function placeSideScripts(
  box: MeasuredLayoutBox,
  base: MeasuredLayoutBox,
  sub: MeasuredLayoutBox | undefined,
  sup: MeasuredLayoutBox | undefined,
  fontSize: number,
): void {
  const gap = fontSize * 0.07;
  const subTop = base.ascent + gap;
  const supTop = base.ascent - gap - (sup?.height ?? 0);
  base.y = sup ? Math.max(0, -supTop) : 0;
  if (sup) {
    sup.x = base.width + gap;
    sup.y = supTop + base.y;
  }
  if (sub) {
    sub.x = base.width + gap;
    sub.y = subTop + base.y;
  }
  box.width = base.width + gap + Math.max(sub?.width ?? 0, sup?.width ?? 0);
  box.height = Math.max(base.y + base.height, sub ? sub.y + sub.height : 0);
  box.ascent = base.y + base.ascent;
}

/** Stack limits around an unadorned operator body without shifting its baseline. */
export function placeOperatorLimits(
  box: MeasuredLayoutBox,
  body: MeasuredLayoutBox,
  sub: MeasuredLayoutBox | undefined,
  sup: MeasuredLayoutBox | undefined,
  fontSize: number,
): void {
  const gap = fontSize * 0.1;
  body.y = sup ? sup.height + gap : 0;
  const bottom = body.y + body.height;
  if (sub) sub.y = bottom + gap;
  box.width = Math.max(body.width, sub?.width ?? 0, sup?.width ?? 0);
  for (const child of [body, sub, sup]) {
    if (child) child.x = (box.width - child.width) / 2;
  }
  box.height = sub ? sub.y + sub.height : bottom;
  box.ascent = body.y + body.ascent;
}

/**
 * 布局大运算符节点。限位已由调用方按当前数学样式布好，本函数负责字形与定位。
 */
export function layoutOperatorNode(
  node: FormulaOperatorNode,
  subBox: MeasuredLayoutBox | undefined,
  supBox: MeasuredLayoutBox | undefined,
  fontSize: number,
  metrics: FormulaMetrics,
  declaredStyle?: MathStyle,
  displayMode = true,
): MeasuredLayoutBox {
  const spec = getBigOperator(node.command)!;
  const inline = declaredStyle !== undefined && declaredStyle !== 'display';
  const glyphScale = inline ? Math.min(1, spec.glyphScale) : spec.glyphScale;
  const legacySize = declaredStyle ? clampFontSize(fontSize * glyphScale) : fontSize * glyphScale;
  const request = { role: 'operator' as const, command: node.command, displayMode: displayMode && !inline };
  const style = { fontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
  const measured = measureGlyph(metrics, spec.glyph, style, request, legacySize);
  const glyphFontSize = measured.fontPaint?.run ? fontSize : legacySize;
  const glyph: MeasuredLayoutBox = {
    kind: 'symbol',
    nodeId: node.id,
    x: 0,
    y: 0,
    ...measured,
    text: spec.glyph,
    fontSize: glyphFontSize,
    fontStyle: 'normal',
  };
  const box: MeasuredLayoutBox = { kind: 'operator', nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  // 5-I14 M5：箭头装饰子盒（仅 \varinjlim/\varprojlim 使用；其它模式恒 undefined）。
  let arrow: MeasuredLayoutBox | undefined;
  // 显式 \limits/\nolimits 后缀覆盖默认限位模式（EDITOR-008）：
  // \limits → under-over（上下堆叠）、\nolimits → sub-sup（右侧）。
  const effectiveMode: OperatorLimitsMode = node.limits === 'nolimits' ? 'sub-sup'
    : node.limits === 'limits' ? 'under-over'
    : inline ? 'sub-sup' : spec.limitsMode;
  // \lim 仅有下限位：即使调用方传入 supBox 也按缺席处理。
  const upperBox = effectiveMode === 'under' ? undefined : supBox;
  if (effectiveMode !== 'sub-sup' && spec.mark === undefined) {
    placeOperatorLimits(box, glyph, subBox, upperBox, fontSize);
    box.children = [glyph];
    if (subBox) box.children.push(subBox);
    if (upperBox) box.children.push(upperBox);
    return box;
  }

  if (effectiveMode === 'sub-sup') {
    // 积分类：限位按上下标规则放在字形右侧，字形坐底于基线。
    const gap = fontSize * 0.07;
    const mark = spec.mark;
    if (mark === undefined) {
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
      // N5：\var*lim 显式 \nolimits 时仍保留本体装饰（线/箭头绘制在字形远离限位的一侧），
      // 与 under-over 分支同一 mark 通道与线厚口径；无 mark 的路径保持原几何不变。
      const thickness = fontSize * 0.06;
      const markGap = fontSize * 0.05;
      glyph.y = mark === 'overline' ? thickness + markGap : 0;
      if (upperBox) {
        upperBox.x = glyph.width + gap;
        upperBox.y = Math.max(0, glyph.y + glyph.ascent - gap - upperBox.height);
      }
      let below = glyph.y + glyph.height;
      let arrowBox: MeasuredLayoutBox | undefined;
      let underlineY: number | undefined;
      const marks: FormulaLayoutMark[] = [];
      if (mark === 'overline') {
        marks.push({
          role: 'overline',
          path: 'M ' + glyph.x + ' ' + (glyph.y - markGap - thickness / 2)
            + ' H ' + (glyph.x + glyph.width),
        });
      } else if (mark === 'underline') {
        underlineY = below + markGap + thickness / 2;
        below = underlineY + thickness / 2;
        marks.push({
          role: 'underline',
          path: 'M ' + glyph.x + ' ' + underlineY + ' H ' + (glyph.x + glyph.width),
        });
      } else if (mark === 'underrightarrow' || mark === 'underleftarrow') {
        const arrowText = mark === 'underrightarrow' ? '→' : '←';
        const arrowMeasured = measureGlyph(metrics, arrowText, {
          fontSize,
          fontFamily: FORMULA_FONT_FAMILY,
          fontStyle: 'normal',
        }, { role: 'math-symbol' });
        arrowBox = {
          kind: 'symbol',
          nodeId: node.id,
          x: glyph.x,
          y: below + markGap,
          ...arrowMeasured,
          width: glyph.width,
          text: arrowText,
          fontSize,
          fontStyle: 'normal',
          stretch: true,
        };
        below = arrowBox.y + arrowBox.height;
      }
      if (subBox) {
        subBox.x = glyph.width + gap;
        subBox.y = below + gap;
      }
      box.width = glyph.width + gap
        + Math.max(subBox?.width ?? 0, upperBox?.width ?? 0);
      box.height = Math.max(
        glyph.y + glyph.height,
        subBox ? subBox.y + subBox.height : 0,
        upperBox ? upperBox.y + upperBox.height : 0,
        arrowBox ? arrowBox.y + arrowBox.height : 0,
      );
      box.ascent = glyph.y + glyph.ascent;
      if (marks.length > 0) {
        box.marks = marks;
      }
      arrow = arrowBox;
    }
  } else {
    // 求和求积类与 \lim 同一堆叠：上限 → 字形 → 下限，各项水平居中。
    const vgap = fontSize * 0.1;
    // 5-I14 M5：\var*lim 本体装饰。线与箭头随基座（字形）宽度绘制在远离限位的一侧，
    // 上下限仍挂在同一 operator 盒内，不外包 \overline{\lim}（否则脚本会挂到外层注记）。
    const mark = spec.mark;
    const thickness = fontSize * 0.06; // 与 overline/underline 布局同一线厚口径
    const markGap = fontSize * 0.05;
    let glyphTop = upperBox ? upperBox.height + vgap : 0;
    if (mark === 'overline') {
      glyphTop += thickness + markGap;
    }
    glyph.y = glyphTop;
    if (upperBox) {
      upperBox.y = 0;
    }
    let below = glyph.y + glyph.height;
    let arrowBox: MeasuredLayoutBox | undefined;
    let underlineY: number | undefined;
    if (mark === 'underline') {
      underlineY = below + markGap + thickness / 2;
      below = underlineY + thickness / 2;
    } else if (mark === 'underrightarrow' || mark === 'underleftarrow') {
      // 箭头取内核既有箭头字形，按字形宽度横向拉伸（stretch）——与宽体重音同绘制口径。
      const arrowText = mark === 'underrightarrow' ? '→' : '←';
      const arrowMeasured = measureGlyph(metrics, arrowText, {
        fontSize,
        fontFamily: FORMULA_FONT_FAMILY,
        fontStyle: 'normal',
      }, { role: 'math-symbol' });
      arrowBox = {
        kind: 'symbol',
        nodeId: node.id,
        x: 0,
        y: below + markGap,
        ...arrowMeasured,
        width: glyph.width,
        text: arrowText,
        fontSize,
        fontStyle: 'normal',
        stretch: true,
      };
      below = arrowBox.y + arrowBox.height;
    }
    if (subBox) {
      subBox.y = below + vgap;
    }
    box.width = Math.max(glyph.width, subBox?.width ?? 0, upperBox?.width ?? 0);
    for (const item of [glyph, arrowBox, subBox, upperBox]) {
      if (item) {
        item.x = (box.width - item.width) / 2;
      }
    }
    box.height = subBox ? subBox.y + subBox.height : below;
    box.ascent = glyph.y + glyph.height / 2;
    const marks: FormulaLayoutMark[] = [];
    if (mark === 'overline') {
      marks.push({
        role: 'overline',
        path: 'M ' + glyph.x + ' ' + (glyph.y - markGap - thickness / 2)
          + ' H ' + (glyph.x + glyph.width),
      });
    } else if (underlineY !== undefined) {
      marks.push({
        role: 'underline',
        path: 'M ' + glyph.x + ' ' + underlineY + ' H ' + (glyph.x + glyph.width),
      });
    }
    if (marks.length > 0) {
      box.marks = marks;
    }
    arrow = arrowBox;
  }

  const children: MeasuredLayoutBox[] = [glyph];
  if (arrow) {
    children.push(arrow);
  }
  if (subBox) {
    children.push(subBox);
  }
  if (upperBox) {
    children.push(upperBox);
  }
  box.children = children;
  return box;
}
