import type { FontPaint } from '../layout/font-types';
import { FORMULA_FONT_FAMILY, SVG_TEXT_SHIFT_EM } from '../layout/constants';
import type { FormulaLayout, FormulaLayoutBox, FormulaLayoutDecoration } from '../layout/types';
import { type BoxBounds, drawsText } from './geometry';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** 默认墨色（公式正文色）。 */
const DEFAULT_INK = '#111827';

export interface DrawnFormula {
  content: SVGGElement;
  placeholders: Map<string, SVGRectElement>;
}

export function applyFormulaSvgSize(svg: SVGSVGElement, bounds: BoxBounds): void {
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const viewBox = `${bounds.left} ${bounds.top} ${width} ${height}`;
  if (svg.getAttribute('viewBox') === viewBox) return;
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', viewBox);
}

export function createFormulaSvgRoot(document: Document, bounds: BoxBounds): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  applyFormulaSvgSize(svg, bounds);
  return svg;
}

export function createSvgLine(
  document: Document,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  role: string,
): SVGLineElement {
  const element = document.createElementNS(SVG_NAMESPACE, 'line');
  element.setAttribute('x1', String(x1));
  element.setAttribute('x2', String(x2));
  element.setAttribute('y1', String(y1));
  element.setAttribute('y2', String(y2));
  element.setAttribute('stroke', stroke);
  element.setAttribute('stroke-width', role === 'caret' ? '1.5' : '1');
  element.setAttribute('data-fx-role', role);
  return element;
}

export function stylePlaceholder(rect: SVGRectElement, active: boolean): void {
  rect.setAttribute('fill', active ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)');
  rect.setAttribute('stroke', active ? '#2563eb' : '#9ca3af');
}

export function createPlaceholder(document: Document, box: FormulaLayoutBox, x = 0, y = 0): SVGRectElement {
  const rect = document.createElementNS(SVG_NAMESPACE, 'rect');
  // Arrow labels can sit flush against the outer SVG. Keep their outline inside the box.
  const inset = box.placeholderRole === 'above' || box.placeholderRole === 'below'
    ? Math.min(0.5, box.width / 2, box.height / 2)
    : 0;
  if (x + inset !== 0) rect.setAttribute('x', String(x + inset));
  if (y + inset !== 0) rect.setAttribute('y', String(y + inset));
  rect.setAttribute('width', String(box.width - inset * 2));
  rect.setAttribute('height', String(box.height - inset * 2));
  rect.setAttribute('rx', '3');
  stylePlaceholder(rect, false);
  rect.setAttribute('stroke-dasharray', '4 3');
  return rect;
}

export function drawFormulaContent(
  document: Document,
  layout: FormulaLayout,
  fontSize: number,
): DrawnFormula {
  const placeholders = new Map<string, SVGRectElement>();
  const content = document.createElementNS(SVG_NAMESPACE, 'g');
  content.appendChild(appendBox(document, fontSize, placeholders, layout.root, 0, 0));
  return { content, placeholders };
}

function appendBox(
  document: Document,
  fontSize: number,
  placeholders: Map<string, SVGRectElement>,
  box: FormulaLayoutBox,
  parentX: number,
  parentY: number,
  inheritedFill: string = DEFAULT_INK,
  inheritedShadow?: string,
): SVGElement {
  const group = document.createElementNS(SVG_NAMESPACE, 'g');
  group.setAttribute('data-fx-box', box.kind);
  group.setAttribute('data-fx-node-id', box.nodeId);
  if (box.kind === 'equationNumber') {
    group.setAttribute('data-fx-role', 'equation-number');
  }
  if (box.kind === 'numberingLeader') {
    group.setAttribute('aria-hidden', 'true');
    group.setAttribute('pointer-events', 'none');
  }
  group.setAttribute('transform', 'translate(' + (box.x - parentX) + ', ' + (box.y - parentY) + ')');
  if (box.boxCommand !== undefined) group.setAttribute('data-fx-command', box.boxCommand);
  if (box.hiddenContent) return group;

  // 有效墨色：color 节点把自己的 fill 传给后代 glyph/记号，否则沿用上层继承色。
  const ink = box.fill ?? inheritedFill;
  // 有效叠影：pmb 节点把自己的 textShadow 传给后代 glyph，否则沿用上层继承影。
  const shadow = box.textShadow ?? inheritedShadow;

  if (box.kind === 'row' || box.kind === 'placeholder') {
    group.setAttribute('data-fx-row-id', box.nodeId);
  }
  if (drawsText(box)) {
    // 文字原子：symbol 为单字形，function 为函数名（sin/log 等），均以文本渲染。
    // T5-B1：`\middle` 为定界符字形（与 delimiterSize 同口径）。
    // T5-A：`\big.` 等空字形定界符的 box.text 保持 undefined，不产出空 `<text>`。
    const text = document.createElementNS(SVG_NAMESPACE, 'text');
    text.setAttribute('x', String(box.textX ?? box.width / 2));
    text.setAttribute('y', String(box.textY ?? box.height / 2));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('font-size', String(box.fontSize ?? fontSize));
    text.setAttribute('font-family', box.fontFamily ?? FORMULA_FONT_FAMILY);
    if (box.fontStyle) {
      // 变量斜体 / 其余正体：可观察的 font-style 属性（EDITOR-005 AC04）。
      text.setAttribute('font-style', box.fontStyle);
    }
    if (box.fontWeight) {
      // 文本模式粗体（\textbf = 700）：可观察的 font-weight 属性。
      text.setAttribute('font-weight', String(box.fontWeight));
    }
    if (shadow !== undefined) {
      // \pmb 伪粗体叠影（0.02em 0.01em 0.04px，currentColor，无颜色分量）。
      text.setAttribute('style', 'text-shadow: ' + shadow);
    }
    text.setAttribute('fill', ink);
    if (box.kind === 'verbatim' || box.fontPaint?.run) text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
    if (box.glyphs) {
      for (const glyph of box.glyphs) {
        const part = document.createElementNS(SVG_NAMESPACE, 'tspan');
        part.setAttribute('x', String(glyph.x));
        part.setAttribute('y', String(glyph.y));
        if (glyph.fontPaint) {
          paintGlyph(part, glyph.fontPaint, glyph.text, glyph.x, glyph.y, box.fontSize ?? fontSize);
        } else {
          part.setAttribute('dy', SVG_TEXT_SHIFT_EM + 'em');
          part.textContent = glyph.text;
        }
        text.appendChild(part);
      }
    } else if (box.fontPaint) {
      paintGlyph(text, box.fontPaint, box.text, box.textX ?? box.width / 2,
        0, box.fontSize ?? fontSize, box.stretch ? box.width : undefined);
    } else {
      if (box.alphabeticBaseline !== undefined) {
        text.setAttribute('y', String(box.alphabeticBaseline));
        text.setAttribute('dominant-baseline', 'alphabetic');
      } else text.setAttribute('dy', SVG_TEXT_SHIFT_EM + 'em');
      text.textContent = box.text;
    }
    if (box.stretch) {
      // 宽体重音/花括号：按盒宽拉伸字形（spacingAndGlyphs 使单字形也可拉满）。
      text.setAttribute('textLength', String(box.width));
      text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
    group.appendChild(text);
    return group;
  }
  if (box.kind === 'placeholder') {
    const rect = createPlaceholder(document, box);
    placeholders.set(box.nodeId, rect);
    group.appendChild(rect);
    return group;
  }
  // 色盒背景/边框矩形先绘（内容覆盖其上）：fcolorbox = 边框（外）+ 背景（内缩
  // fboxrule 后填满），colorbox = 背景满框；border 色/线宽与 background 均取盒自身值。
  if (box.background !== undefined || box.border !== undefined) {
    const inset = box.border?.width ?? 0;
    if (box.border) {
      const halfRule = box.border.width / 2;
      const frame = document.createElementNS(SVG_NAMESPACE, 'rect');
      frame.setAttribute('x', String(halfRule));
      frame.setAttribute('y', String(halfRule));
      frame.setAttribute('width', String(box.width - box.border.width));
      frame.setAttribute('height', String(box.height - box.border.width));
      frame.setAttribute('fill', 'none');
      frame.setAttribute('stroke', box.border.color ?? ink);
      frame.setAttribute('stroke-width', String(box.border.width));
      frame.setAttribute('data-fx-role', 'color-box-border');
      group.appendChild(frame);
    }
    if (box.background !== undefined) {
      const bg = document.createElementNS(SVG_NAMESPACE, 'rect');
      bg.setAttribute('x', String(inset));
      bg.setAttribute('y', String(inset));
      bg.setAttribute('width', String(box.width - inset * 2));
      bg.setAttribute('height', String(box.height - inset * 2));
      bg.setAttribute('fill', box.background);
      bg.setAttribute('data-fx-role', 'color-box-background');
      group.appendChild(bg);
    }
  }
  if (box.children?.length) {
    const children = box.mirrorX ? document.createElementNS(SVG_NAMESPACE, 'g') : group;
    if (box.mirrorX) {
      children.setAttribute('transform', `translate(${box.width} 0) scale(-1 1)`);
      group.appendChild(children);
    }
    for (const child of box.children) {
      children.appendChild(appendBox(document, fontSize, placeholders, child, box.x, box.y, ink, shadow));
    }
  }
  for (const mark of box.marks ?? []) {
    if (mark.glyph !== undefined) {
      // 字形记号（5-I11 定界符）：以 text 绘制，中心点对齐（与文本原子同口径）。
      const text = document.createElementNS(SVG_NAMESPACE, 'text');
      text.setAttribute('x', String(mark.glyphX ?? 0));
      text.setAttribute('y', String(mark.glyphY ?? 0));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('font-size', String(mark.glyphFontSize ?? fontSize));
      if (mark.glyphFontFamily) text.setAttribute('font-family', mark.glyphFontFamily);
      text.setAttribute('font-style', 'normal');
      text.setAttribute('fill', ink);
      text.setAttribute('data-fx-role', mark.role);
      if (mark.fontPaint) paintGlyph(text, mark.fontPaint, mark.glyph,
        mark.glyphX ?? 0, mark.glyphY ?? 0, mark.glyphFontSize ?? fontSize);
      else text.textContent = mark.glyph;
      group.appendChild(text);
      continue;
    }
    const path = document.createElementNS(SVG_NAMESPACE, 'path');
    path.setAttribute('d', mark.path);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', ink);
    // 规则线（hline/vline 等）由 mark 带 0.04em 线宽；定界符等沿用默认 1.25。
    path.setAttribute('stroke-width', mark.strokeWidth !== undefined ? String(mark.strokeWidth) : '1.25');
    if (box.kind === 'mathAnnotation' || box.kind === 'rule') {
      path.setAttribute('data-math-mark', mark.role);
    }
    if (mark.role === 'rule') {
      path.setAttribute('fill', ink);
      path.removeAttribute('stroke');
      path.removeAttribute('stroke-width');
    }
    if (mark.role === 'stretchy-arrow' || mark.role === 'cancel' || mark.role === 'bcancel'
      || mark.role === 'xcancel' || mark.role === 'phase') {
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
    }
    if (mark.strokeLinecap) path.setAttribute('stroke-linecap', mark.strokeLinecap);
    if (mark.dashed) {
      // 虚线记号（\hdashline / array `:` 列分隔）：仅样式契约，图案不入境。
      path.setAttribute('stroke-dasharray', '4 3');
    }
    path.setAttribute('data-fx-role', mark.role);
    group.appendChild(path);
  }
  if (box.decoration?.shapes.length) {
    group.appendChild(drawDecoration(document, box.decoration, ink));
  }
  if (box.ruleY !== undefined) {
    group.appendChild(createSvgLine(document, 0, box.ruleY - box.y, box.width, box.ruleY - box.y, ink, 'frac-rule'));
  }
  return group;
}

function paintGlyph(
  element: SVGTextElement | SVGTSpanElement, paint: FontPaint, legacyText: string,
  center: number, top: number, fontSize: number, stretchWidth?: number,
): void {
  element.setAttribute('dominant-baseline', 'alphabetic');
  element.setAttribute('y', String(top + paint.baseline));
  const run = paint.run;
  if (!run) {
    element.textContent = legacyText;
    return;
  }
  element.setAttribute('text-anchor', 'start');
  element.setAttribute('x', String(center - (stretchWidth ?? run.metrics.advance * fontSize) / 2));
  element.setAttribute('font-family', run.fontFamily);
  element.setAttribute('font-style', run.fontStyle);
  element.setAttribute('font-weight', String(run.fontWeight));
  element.style.setProperty('font-synthesis', 'none');
  element.style.setProperty('font-kerning', 'none');
  element.style.setProperty('font-variant-ligatures', 'none');
  if (run.faceId !== undefined) element.setAttribute('data-fx-font-face', run.faceId);
  element.textContent = run.text;
}

function drawDecoration(document: Document, decoration: FormulaLayoutDecoration, ink: string): SVGGElement {
  const group = document.createElementNS(SVG_NAMESPACE, 'g');
  group.setAttribute('data-fx-role', 'decoration');
  group.setAttribute('data-fx-command', decoration.command);
  group.setAttribute('data-fx-width', String(decoration.width));
  group.setAttribute('data-fx-height', String(decoration.height));
  group.setAttribute('data-fx-font-size', String(decoration.fontSize));
  group.setAttribute('transform', `translate(${decoration.x}, ${decoration.y})`);
  group.setAttribute('pointer-events', 'none');
  group.setAttribute('fill', ink);

  for (const shape of decoration.shapes) {
    const element = document.createElementNS(SVG_NAMESPACE, shape.kind);
    switch (shape.kind) {
      case 'circle':
        element.setAttribute('cx', String(shape.cx));
        element.setAttribute('cy', String(shape.cy));
        element.setAttribute('r', String(shape.radius));
        if (shape.strokeWidth !== undefined) {
          element.setAttribute('fill', 'none');
          element.setAttribute('stroke', ink);
          element.setAttribute('stroke-width', String(shape.strokeWidth));
        }
        break;
      case 'rect':
        element.setAttribute('x', String(shape.x));
        element.setAttribute('y', String(shape.y));
        element.setAttribute('width', String(shape.width));
        element.setAttribute('height', String(shape.height));
        break;
      case 'path':
        element.setAttribute('d', shape.path);
        element.setAttribute('fill', 'none');
        element.setAttribute('stroke', ink);
        element.setAttribute('stroke-width', String(shape.strokeWidth));
        element.setAttribute('stroke-linecap', 'butt');
        element.setAttribute('stroke-linejoin', 'round');
        break;
    }
    group.appendChild(element);
  }
  return group;
}
