import { getDelimiter } from '../kernel/delimiters';
import { scaleSpacingEm, texLengthPixels } from '../kernel/fraction';
import { getHorizontalSpacing } from '../kernel/horizontal-spacing';
import { SUBSTACK_FONT_SCALE, isCenteredEnv } from '../kernel/multiline-env';
import { getChildRows } from '../kernel/nodes';
import { getSpacing } from '../kernel/spacing';
import { getText } from '../kernel/text';
import type { FormulaNode, MathFontFamily } from '../kernel/types';
import { layoutAccent, layoutFunction, layoutLabelGlyph, layoutOperator, layoutOverUnder, layoutScripts, layoutSymbol } from './atoms';
import { layoutUnaryBox } from './boxes';
import { layoutCdNode } from './cd';
import { FORMULA_FONT_FAMILY, SVG_TEXT_SHIFT_EM } from './constants';
import type { LayoutContext, MeasuredBox } from './context';
import { applyDeclaration, fontSizeForStyle, forFraction, forScript, withStyle, type DeclarationStyle } from './declarations';
import { isMiddleBoundary, layoutDelimiterGroup, layoutMiddle, layoutSizedDelimiter } from './delims';
import { resolveSymbolGlyph } from './font';
import { FRAC_TEXT_SCALE, fractionStyle, layoutFraction, layoutFractionVariant, layoutRadical } from './frac';
import { layoutMathAnnotation, layoutRule } from './math-annotations';
import { layoutMatrixNode } from './matrix';
import { layoutMultilineNode, layoutSubstackNode } from './multiline';
import { layoutStretchyArrow } from './stretchy-arrow';
import { MONO_FAMILY, textFamilyOf, textStyleOf, type TextStyle } from './text';
import { measureGlyph, usesFontProvider } from './typography';
import type { FormulaMetrics } from './types';

function placeTextBox(box: MeasuredBox, content: MeasuredBox, fontSize: number, frame?: { color?: string }): void {
  const rule = frame ? fontSize * 0.04 : 0;
  const padding = fontSize * 0.3 + rule;
  content.x = padding;
  content.y = padding;
  box.width = content.width + padding * 2;
  box.height = content.height + padding * 2;
  box.ascent = content.ascent + padding;
  box.children = [content];
  if (frame) box.border = { color: frame.color, width: rule };
}

export function layoutNode(
  context: LayoutContext,
  node: FormulaNode,
  inheritedFontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  textStyle?: TextStyle,
  mathFamily?: MathFontFamily,
  middleHeight?: number,
  scriptStyle = false,
  next?: FormulaNode,
  displayMode = true,
  declarationStyle?: DeclarationStyle,
  availableWidth = Number.POSITIVE_INFINITY,
): MeasuredBox {
  const { boundaryReuse, layoutRow, readonlyLayout } = context;
  // T5-B1：第二遍布局时，边界节点（见 {@link isMiddleBoundary}）的子树不受本组
  // 目标高度影响，直接复用第一遍量好的盒，避免逐层重入内层组的两遍布局（指数级）。
  // 只复制顶层盒：坐标由新父行写入，不可改变复用的原盒。
  const reused = boundaryReuse !== undefined && isMiddleBoundary(node)
    ? boundaryReuse.get(node.id)
    : undefined;
  if (reused) {
    return { ...reused, x: 0, y: 0 };
  }
  const activeStyle = node.type === 'frac' ? fractionStyle(node, declarationStyle) : declarationStyle;
  const fontSize = activeStyle === declarationStyle
    ? inheritedFontSize
    : fontSizeForStyle(activeStyle, rootFontSize, inheritedFontSize);
  const box: MeasuredBox = { kind: node.type, nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  if (node.type === 'declaration' || node.type === 'breakControl') return box;
  if (node.type === 'cd') {
    return layoutCdNode(node, fontSize, (row, label) => layoutRow(
      row, 'cell', label ? fontSize * 0.68 : fontSize, metrics, rootFontSize,
      Number.POSITIVE_INFINITY, undefined, mathFamily, false, undefined, label, false, true,
    ).box, readonlyLayout);
  }
  if (node.type === 'box') {
    if (node.command === 'mathstrut') {
      const paren = context.layoutNode({ type: 'symbol', id: node.id, value: '(' }, fontSize, metrics, rootFontSize, textStyle, mathFamily);
      return layoutUnaryBox(node, paren);
    }
    const style = node.bodyMode === 'text'
      ? textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const }
      : undefined;
    const body = layoutRow(
      node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, style, mathFamily,
      false, undefined, scriptStyle, false, displayMode, activeStyle,
    ).box;
    const raise = node.command === 'raisebox' ? texLengthPixels(node.distance, rootFontSize, fontSize) : 0;
    return layoutUnaryBox(node, body, raise);
  }
  // T5-B1：`middleHeight`（外层 `\left` 组的目标高度）只在同一 delimiters 组内
  // 向 body 递归透传；止于 `\frac` 实参、矩阵类（matrix/multiline/substack）与
  // 嵌套 `delimiters`——那些上下文里的 `\middle` 取自然高度、不加 0.05em（§7.1）。
  const innerMiddleHeight = isMiddleBoundary(node) ? undefined : middleHeight;
  if (node.type === 'inlineMath') {
    const bodyBox = layoutRow(
      node.body, 'body', fontSize, metrics, fontSize, Number.POSITIVE_INFINITY, undefined, undefined,
      false, undefined, false, false, false, applyDeclaration('textstyle', undefined, 'text'),
    ).box;
    return { ...box, width: bodyBox.width, height: bodyBox.height, ascent: bodyBox.ascent, children: [bodyBox] };
  }
  if (node.type === 'rule') {
    const resolved = resolveSymbolGlyph({ type: 'symbol', id: node.id, value: 'x' }, mathFamily);
    const style = {
      fontSize,
      fontFamily: resolved.fontFamily ?? FORMULA_FONT_FAMILY,
      fontStyle: resolved.fontStyle,
      fontWeight: resolved.fontWeight,
      ...textStyle,
    };
    const offset = metrics.measureBaselineOffset?.(style);
    const baseline = usesFontProvider(metrics) ? 0 : (offset !== undefined && Number.isFinite(offset) ? offset : fontSize * 0.25)
      + fontSize * SVG_TEXT_SHIFT_EM;
    const width = texLengthPixels(node.width, rootFontSize, fontSize);
    const height = texLengthPixels(node.height, rootFontSize, fontSize);
    const raise = node.raise ? texLengthPixels(node.raise, rootFontSize, fontSize) : 0;
    return layoutRule(node.id, width, height, raise, baseline);
  }
  if (node.type === 'mathAnnotation') {
    const actuarialStyle = { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
    if (node.command === 'angln') {
      const content = context.layoutNode({ type: 'symbol', id: node.id, value: 'n' }, fontSize, metrics, rootFontSize, actuarialStyle);
      return layoutMathAnnotation(node.id, node.command, content, fontSize);
    }
    const boxed = node.command === 'boxed';
    const actuarial = node.command === 'angl';
    const content = layoutRow(
      node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY,
      actuarial ? actuarialStyle : textStyle, actuarial ? undefined : mathFamily,
      false, undefined, !boxed && scriptStyle, false, boxed || displayMode, boxed ? undefined : activeStyle,
    ).box;
    return layoutMathAnnotation(node.id, node.command, content, fontSize);
  }
  if (node.type === 'verbatim') {
    const text = node.value.replace(/[ \t]/g, (space) => {
      if (space === '\t') return '    ';
      return node.starred ? '\u2423' : ' '; // U+2423 OPEN BOX
    });
    const style = { fontSize, fontFamily: MONO_FAMILY, fontStyle: 'normal' as const };
    const measured = measureGlyph(metrics, text || ' ', style, { role: 'verbatim', textFamily: 'mono' });
    return { ...box, ...style, ...measured, text };
  }
  if (node.type === 'symbol') {
    return layoutSymbol(node, box, fontSize, metrics, textStyle, mathFamily, next, displayMode, scriptStyle);
  }
  if (node.type === 'function') {
    return layoutFunction(node, box, fontSize, metrics, mathFamily, displayMode, scriptStyle);
  }
  if (node.type === 'operator' || node.type === 'customOperator') {
    return layoutOperator(
      layoutRow, node, box, fontSize, metrics, rootFontSize, mathFamily, innerMiddleHeight, activeStyle, displayMode, scriptStyle,
    );
  }
  if (node.type === 'matrix') {
    // 单元格按整字号布好（空单元格走 placeholder 宽度规则）；smallmatrix 单元格字号
    // ×0.7（R1）。网格与标记由 matrix 模块完成——列距随单元格字号、行距随外框字号。
    const small = node.env === 'smallmatrix';
    const localStyle = small ? withStyle(activeStyle, 'script') : activeStyle;
    const cellFontSize = fontSizeForStyle(localStyle, rootFontSize, small ? fontSize * 0.7 : fontSize);
    const cellBoxes = node.cells.map((cell) => layoutRow(
      cell, 'cell', cellFontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily,
      false, innerMiddleHeight, scriptStyle || small, false, displayMode, localStyle,
    ).box);
    return layoutMatrixNode(node, cellBoxes, cellFontSize, fontSize);
  }
  if (node.type === 'multiline') {
    // 多行对齐：单元格整字号布好，行参差（rows[r][c]），对齐列管道由 multiline 模块完成。
    // 对齐模式（非 gather 系）单元格首 bin/rel 启用空组前缀左边间距（裁定 5）。
    const leadingBinrel = !isCenteredEnv(node.env);
    const rowBoxes = node.rows.map((rowCells) =>
      rowCells.map((cell) =>
        layoutRow(cell, 'cell', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, leadingBinrel, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box,
      ),
    );
    return layoutMultilineNode(node, rowBoxes, fontSize, (number, rowIndex) => {
      const id = node.id + ':number:' + rowIndex;
      const glyph = layoutLabelGlyph('(' + number + ')', id + ':glyph', fontSize, metrics);
      return {
        kind: 'equationNumber', nodeId: id, x: 0, y: 0,
        width: glyph.width, height: glyph.height, ascent: glyph.ascent, children: [glyph],
      };
    }, context.suppressLocalLabels);
  }
  if (node.type === 'substack') {
    // \substack：脚本尺寸（×0.7）单元格，单列居中、行距 0.05em。
    const cellBoxes = node.rows.map((row) =>
      layoutRow(row, 'cell', fontSize * SUBSTACK_FONT_SCALE, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false, innerMiddleHeight, true, false, displayMode, withStyle(activeStyle, 'script')).box,
    );
    return layoutSubstackNode(node, cellBoxes, fontSize);
  }
  if (node.type === 'cr') {
    // 顶层换行：零尺寸占位，layoutRow 内按行流折行接入（不在此产生几何）。
    return box;
  }
  if (node.type === 'numberSuppression') {
    return box;
  }
  if (node.type === 'formulaTag') {
    const content = layoutRow(
      node.content, 'content', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY,
      { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' },
    ).box;
    const labelId = node.id + ':label';
    const children = node.starred ? [content] : [
      layoutLabelGlyph('(', labelId + ':open', fontSize, metrics),
      content,
      layoutLabelGlyph(')', labelId + ':close', fontSize, metrics),
    ];
    const ascent = Math.max(...children.map((child) => child.ascent));
    let width = 0;
    let height = 0;
    for (const child of children) {
      child.x = width;
      child.y = ascent - child.ascent;
      width += child.width;
      height = Math.max(height, child.y + child.height);
    }
    box.children = [{ kind: 'equationNumber', nodeId: labelId, x: 0, y: 0, width, height, ascent, children }];
    if (context.suppressLocalLabels) box.hiddenContent = true;
    return box;
  }
  if (node.type === 'spacing') {
    // 显式间距原子：无字形、零高度，宽度 = 显式间距 em × 字号。
    const horizontal = getHorizontalSpacing(node.command);
    if (!horizontal) return { ...box, width: (getSpacing(node.command)?.em ?? 0) * fontSize };
    if (node.length) {
      return { ...box, horizontalSpacing: true, width: texLengthPixels(node.length, rootFontSize, fontSize) };
    }
    if (textStyle && horizontal.text === 'space') {
      const { width, height, ascent } = measureGlyph(metrics, ' ', { fontSize, ...textStyle }, {
        role: 'text', textFamily: textFamilyOf(textStyle), displayMode,
      });
      return { ...box, horizontalSpacing: true, width, height, ascent };
    }
    const em = textStyle && typeof horizontal.text === 'number' ? horizontal.text : horizontal.em ?? 0;
    return { ...box, horizontalSpacing: true, width: scaleSpacingEm(em, fontSize) };
  }
  if (node.type === 'accent') {
    return layoutAccent(
      layoutRow, node, fontSize, metrics, rootFontSize, textStyle, mathFamily, innerMiddleHeight,
      activeStyle, displayMode, scriptStyle, readonlyLayout,
    );
  }
  if (node.type === 'overunder') {
    return layoutOverUnder(
      layoutRow, node, fontSize, metrics, rootFontSize, textStyle, mathFamily, innerMiddleHeight,
      activeStyle, displayMode, scriptStyle, readonlyLayout,
    );
  }
  if (node.type === 'text') {
    // 文本模式：内容整字号、逐字符按文本样式布好（无自动间距），
    // 内容行作为一个 'row' 子盒；整体 'text' 盒整包住内容行。
    const entry = getText(node.command);
    if (!entry) {
      throw new Error('unknown text command: ' + node.command);
    }
    const contentStyle = textStyleOf(entry, textStyle);
    const textWidth = entry.bareArgument ? Number.POSITIVE_INFINITY : availableWidth;
    const contentBox = layoutRow(
      node.content, 'content', fontSize, metrics, rootFontSize, textWidth, contentStyle, undefined,
      false, undefined, scriptStyle, false, displayMode, activeStyle,
    ).box;
    box.width = contentBox.width;
    box.height = contentBox.height;
    box.ascent = contentBox.ascent;
    box.children = [contentBox];
    if (node.command === 'fbox') {
      placeTextBox(box, contentBox, fontSize, {});
    }
    if (node.command === 'sout' && contentBox.width > 0 && node.content.children.length > 0) {
      // Text rows align at the middle anchor; the visible letters use an alphabetic baseline below it.
      const baselineOffset = metrics.measureBaselineOffset?.({ fontSize, ...contentStyle }) ?? fontSize * 0.25;
      const y = usesFontProvider(metrics) ? contentBox.ascent - fontSize * 0.2155
        : contentBox.ascent + baselineOffset + fontSize * (SVG_TEXT_SHIFT_EM - 0.2155);
      box.marks = [{ role: 'strikethrough', path: 'M0,' + y + ' H' + contentBox.width, strokeWidth: fontSize * 0.04 }];
    }
    if (node.command === 'textcircled') {
      const diameter = Math.max(fontSize * 0.8, Math.hypot(contentBox.width, contentBox.height) + fontSize * 0.22);
      const center = diameter / 2;
      const strokeWidth = fontSize * 0.04;
      contentBox.x = center - contentBox.width / 2;
      contentBox.y = center - contentBox.height / 2;
      box.width = diameter;
      box.height = diameter;
      box.ascent = contentBox.y + contentBox.ascent;
      box.decoration = {
        command: node.command, x: 0, y: 0, width: diameter, height: diameter, fontSize,
        shapes: [{ kind: 'circle', cx: center, cy: center, radius: center - strokeWidth / 2, strokeWidth }],
      };
    }
    return box;
  }
  if (node.type === 'color') {
    // 颜色（前景色上下文）：body 按数学模式整字号布好（体内部保留自动间距），
    // 整体包一层 'color' 盒、fill 记录前景色——后代 glyph/记号 fill 继承此色。
    // 间距类透传（\color 隐式体对外首/末边缘）由 spacing.ts 边缘函数处理。
    // 数学字族语境穿过 color 节点继续向体传播（ink 与字体两管道彼此独立）。
    const bodyBox = layoutRow(node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY,
      node.textBody ? textStyle : undefined, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box;
    box.width = bodyBox.width;
    box.height = bodyBox.height;
    box.ascent = bodyBox.ascent;
    box.children = [bodyBox];
    box.fill = node.color;
    return box;
  }
  if (node.type === 'colorBox') {
    // 色盒：体 = 文本模式（正体衬线、无自动间距，KaTeX hbox 同口径）。
    // 几何：fboxsep 0.3em、fboxrule 0.04em（fcolorbox）；padding = fboxsep + fboxrule。
    // 背景/边框矩形先绘、内容按 padding 偏移（draw.ts 负责矩形）。
    const contentStyle: TextStyle = textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' };
    const contentBox = layoutRow(
      node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, contentStyle, undefined,
      false, undefined, scriptStyle, false, displayMode, activeStyle,
    ).box;
    placeTextBox(box, contentBox, fontSize, node.border === undefined ? undefined : { color: node.border });
    box.background = node.background;
    return box;
  }
  if (node.type === 'font') {
    // 数学字族语境：族按后代传播，内层 font 覆盖外层（options.withFont 语义）。
    // body 数学模式整字号布好（体内部保留自动间距），整体包一层 'font' 盒。
    // 字形解析在 symbol/function 叶处按 mathFamily 完成（体现族/字重/体式/映射）。
    const bodyBox = layoutRow(
      node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, node.family, false, innerMiddleHeight, scriptStyle, false, displayMode,
    ).box;
    box.width = bodyBox.width;
    box.height = bodyBox.height;
    box.ascent = bodyBox.ascent;
    box.children = [bodyBox];
    return box;
  }
  if (node.type === 'pmb') {
    // \pmb 伪粗体：body 数学模式整字号布好（体内部保留自动间距），
    // 整体包一层 'pmb' 盒、textShadow 记录叠影参数——后代 glyph 继承此叠影；
    // 体盒度量不变（shadow 不参与布局）。字体语境穿过 pmb 继续向体传播。
    const bodyBox = layoutRow(
      node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode,
    ).box;
    box.width = bodyBox.width;
    box.height = bodyBox.height;
    box.ascent = bodyBox.ascent;
    box.children = [bodyBox];
    box.textShadow = '0.02em 0.01em 0.04px';
    return box;
  }
  if (node.type === 'frac' && node.variant) {
    return layoutFractionVariant(
      layoutRow, node, node.variant, box, fontSize, metrics, rootFontSize, mathFamily,
      innerMiddleHeight, scriptStyle, displayMode, activeStyle,
    );
  }
  const slots = getChildRows(node).map(({ role, row }) => {
    const size = role === 'index' ? fontSize * 0.55
      : role === 'sub' || role === 'sup' || role === 'above' || role === 'below' ? fontSize * 0.68
      : node.type === 'frac' && node.style === 'text' ? fontSize * FRAC_TEXT_SCALE
      : fontSize;
    const childScriptStyle = scriptStyle || role === 'index' || role === 'sub' || role === 'sup'
      || role === 'above' || role === 'below';
    const hasClosingDelimiter = node.type === 'delimiters' && getDelimiter(node.close)?.glyph !== '';
    const childStyle = node.type === 'frac' ? forFraction(activeStyle)
      : role === 'index' ? withStyle(activeStyle, 'scriptscript')
      : role === 'sub' || role === 'sup' || role === 'above' || role === 'below' ? forScript(activeStyle)
      : activeStyle;
    return layoutRow(
      row, role, size, metrics, rootFontSize, Number.POSITIVE_INFINITY, textStyle, mathFamily, false,
      innerMiddleHeight, childScriptStyle, hasClosingDelimiter, displayMode && node.type !== 'frac', childStyle,
    ).box;
  });
  box.children = slots;
  const first = slots[0];

  switch (node.type) {
    case 'stretchyArrow':
      return layoutStretchyArrow(node, first, slots[1], fontSize);
    case 'frac':
      layoutFraction(box, slots, fontSize);
      break;
    case 'radical':
      layoutRadical(box, node.index ? first : undefined, slots.at(-1)!, fontSize);
      break;
    case 'mod': {
      if (node.command) {
        const upright = { fontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
        const token = (text: string): MeasuredBox => {
          const measure = measureGlyph(metrics, text, upright, { role: 'label', displayMode });
          return {
            kind: 'symbol', nodeId: node.id, x: 0, y: 0, ...measure, ...upright,
            text,
          };
        };
        const open = token('(');
        const close = token(')');
        const label = node.command === 'pmod' ? token('mod') : undefined;
        const children = label ? [open, label, first, close] : [open, first, close];
        open.x = displayMode && !scriptStyle ? fontSize : fontSize * 8 / 18;
        if (label) label.x = open.x + open.width;
        first.x = open.x + open.width + (label ? label.width + fontSize / 3 : 0);
        close.x = first.x + first.width;
        box.ascent = Math.max(...children.map((child) => child.ascent));
        for (const child of children) child.y = box.ascent - child.ascent;
        box.width = close.x + close.width;
        box.height = Math.max(...children.map((child) => child.y + child.height));
        box.children = children;
        break;
      }
      const measured = measureGlyph(metrics, 'mod', {
        fontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal',
      }, { role: 'function', displayMode });
      const preGap = scriptStyle && activeStyle ? 1 / 3 : displayMode && !scriptStyle ? 1 : 2 / 3;
      const label: MeasuredBox = {
        kind: 'function', nodeId: node.id, x: fontSize * preGap,
        y: 0, ...measured,
        fontSize, text: 'mod', fontStyle: 'normal',
      };
      box.ascent = Math.max(label.ascent, first.ascent);
      label.y = box.ascent - label.ascent;
      first.x = label.x + label.width + fontSize / 3;
      first.y = box.ascent - first.ascent;
      box.width = first.x + first.width;
      box.height = Math.max(label.y + label.height, first.y + first.height);
      box.children = [label, first];
      break;
    }
    case 'scripts':
      layoutScripts(node, box, slots, fontSize);
      break;
    case 'delimiters':
      layoutDelimiterGroup(context, node, box, first, fontSize, metrics, rootFontSize, mathFamily, scriptStyle, displayMode, activeStyle);
      break;
    case 'delimiterSize':
      layoutSizedDelimiter(node, box, fontSize, metrics);
      break;
    case 'middle':
      layoutMiddle(node, box, fontSize, middleHeight, metrics);
      break;
    case 'mathClass':
    case 'group':
      box.width = first.width;
      box.height = first.height;
      box.ascent = first.ascent;
      break;
    default: {
      // 编译期穷举保护：新增节点类型而未加布局分支时，这里立即报编译错误，
      // 而不是在布局时静默产出零尺寸盒子（pro0813 §10 建议）。
      const unhandled: never = node;
      throw new Error('unhandled node type in layout: ' + String((unhandled as FormulaNode).type));
    }
  }
  return box;
}
