import { getTextAccent, hasGeometricDecoration } from '../kernel/accents';
import { computeFormulaNumberingFromDoc } from '../numbering/calculate';
import type { FormulaNumberingLabel } from '../numbering/core';
import { placeNumbering, type NumberLabel, type NumberedBodyRow } from './numbering';
import { smartRowBoundaries, validLayoutWidth } from './wrap';
import { getChildRows, isLiteralPrime } from '../kernel/nodes';
import { fractionRuleWidth, scaleSpacingEm, texLengthPixels } from '../kernel/fraction';
import { getHorizontalSpacing } from '../kernel/horizontal-spacing';
import { getSpacing } from '../kernel/spacing';
import { getDelimiter, getSizeCommand, SIZE_TO_MAX_HEIGHT_EM } from '../kernel/delimiters';
import { getText, isOrdinaryTextSpace } from '../kernel/text';
import type { FormulaDoc, FormulaFractionNode, FormulaFractionVariant, FormulaNode, FormulaRow, FormulaRowRole, MathFontFamily } from '../kernel/types';
import { layoutAccentNode } from './accent';
import { layoutUnaryBox } from './boxes';
import { layoutCdNode } from './cd';
import { isRowTransparent, rowBreakControls } from './break-controls';
import {
  applyDeclaration,
  fontSizeForStyle,
  forFraction,
  forScript,
  rootSizeForDeclarations,
  scriptMathStyle,
  withStyle,
} from './declarations';
import type { DeclarationStyle, MathStyle } from './declarations';
import { resolveFunctionFont, resolveSymbolGlyph } from './font';
import { layoutMatrixNode } from './matrix';
import { layoutMultilineNode, layoutSubstackNode } from './multiline';
import { SUBSTACK_FONT_SCALE, isCenteredEnv, isNumberingControl, isNumberingEnv } from '../kernel/multiline-env';
import { layoutOperatorNode, placeOperatorLimits, placeSideScripts } from './operators';
import { layoutOverUnderNode } from './overunder';
import { layoutStretchyArrow } from './stretchy-arrow';
import { layoutMathAnnotation, layoutRule } from './math-annotations';
import { MONO_FAMILY, textFamilyOf, textStyleOf } from './text';
import type { TextStyle } from './text';
import type { FontPaint } from './font-types';
import { measureGlyph, measureSystemGlyph, scaleFontRun, usesFontProvider } from './typography';
import {
  demotedBinaryIndices,
  isRaisedColon,
  leftMathClassOfNode,
  mathRowGapEm,
  onlyMathAtom,
  rightMathClassOfNode,
} from './spacing';
import type {
  FormulaLayout,
  FormulaLayoutBox,
  FormulaLayoutMark,
  FormulaLayoutOptions,
  FormulaMetrics,
  FormulaMetricsStyle,
  FormulaVisualLine,
  FormulaRowFragment,
  FormulaSoftWrap,
  MeasuredLayoutBox,
} from './types';

export const FORMULA_FONT_FAMILY = 'Cambria, Georgia, "Times New Roman", serif';
export const DEFAULT_FONT_SIZE = 32;
export const SVG_TEXT_SHIFT_EM = 0.1;

/** \tfrac 文本档分子分母字号比例（display 档 1.0×）。 */
const FRAC_TEXT_SCALE = 0.7;

type MeasuredBox = MeasuredLayoutBox;

/**
 * T5-B1：`\middle` 两遍布局第二遍的边界子树复用表（nodeId → 第一遍已量的盒）。
 * 边界节点（`\frac`/矩阵类/嵌套 `delimiters`）的子树不受外层 `middleHeight`
 * 影响，第二遍直接复用第一遍结果即可；否则每层组都重新进入内层组的两遍布局，
 * 深嵌套时最深层工作量按约 2^深度 增长（professor 在途预审 D 类发现）。
 * **作用域限于单次 `layoutFormula` 调用**：入口清空、出口恢复上一层，避免
 * `metrics.measureText` 回调里重入 `layoutFormula` 时拿到外层（可能不同字号、
 * 甚至不同文档）的盒——nodeId 相同但字号不同会取错盒。
 * 同一调用内嵌套组各自的两遍布局仍彼此独立（见 `delimiters` 分支的保存/恢复）。
 */
let boundaryReuse: Map<string, MeasuredBox> | undefined;
let readonlyLayout = false;
let suppressLocalLabels = false;

/**
 * 从第一遍盒树收集边界节点的盒（键为 nodeId）。
 * 遇到边界节点即记录并**停止下钻**：该子树整棵会被复用，其内部节点不会再被查询。
 */
function collectBoundaryBoxes(box: MeasuredBox, into = new Map<string, MeasuredBox>()): Map<string, MeasuredBox> {
  if (isMiddleBoundaryKind(box.kind)) {
    into.set(box.nodeId, box);
    return into;
  }
  for (const child of box.children ?? []) {
    collectBoundaryBoxes(child, into);
  }
  return into;
}

/** 边界节点的盒种类（与 {@link isMiddleBoundary} 一一对应）。 */
function isMiddleBoundaryKind(kind: string): boolean {
  return kind === 'frac' || kind === 'matrix' || kind === 'multiline' || kind === 'substack' || kind === 'delimiters' || kind === 'cd';
}

export function layoutFormula(
  doc: FormulaDoc,
  metrics: FormulaMetrics,
  options: FormulaLayoutOptions = {},
  readonly = false,
): FormulaLayout {
  const fontSize = rootSizeForDeclarations(doc.root, options.fontSize ?? DEFAULT_FONT_SIZE, DEFAULT_FONT_SIZE);
  const maxWidth = validLayoutWidth(options.maxWidth);
  // T5-B1：边界复用表只在本次顶层布局内有效。`measureText` 若重入本函数
  // （同文档不同字号、或另一份文档），内层调用必须从空表开始，不能继承外层的盒。
  const outerReuse = boundaryReuse;
  const outerReadonly = readonlyLayout;
  const outerLabels = suppressLocalLabels;
  boundaryReuse = undefined;
  readonlyLayout = readonly;
  suppressLocalLabels = options.numbered !== undefined || options.numberingLabels !== undefined;
  try {
    const substantive = doc.root.children.filter((node) =>
      !['declaration', 'breakControl', 'spacing'].includes(node.type));
    const sole = substantive.length === 1 ? substantive[0] : undefined;
    const environment = sole?.type === 'multiline' ? sole : undefined;
    const hasTag = doc.root.children.some((node) => node.type === 'formulaTag');
    const managed = options.numbered !== undefined || options.numberingLabels !== undefined
      || (Number.isFinite(maxWidth) && (hasTag || (environment && isCenteredEnv(environment.env))));
    if (managed) return layoutNumberedFormula(doc, metrics, options, maxWidth, fontSize, environment);
    const { box, lines } = layoutRow(
      doc.root, 'root', fontSize, metrics, fontSize, options.wrap === false ? Infinity : maxWidth, undefined, undefined, false,
      undefined, false, false, options.displayMode ?? true, undefined, { wrap: options.wrap },
    );
    const anchor = box.children?.find((item) => item.kind === 'formulaTag');
    const label = anchor?.children?.[0];
    if (anchor && label) {
      const line = lines[0];
      const extraHeight = Math.max(0, label.height - line.height);
      if (extraHeight > 0) {
        // An emptied tag slot still needs its placeholder to fit inside the SVG.
        for (const child of box.children ?? []) {
          child.y += extraHeight / 2;
        }
        line.height += extraHeight;
        box.height += extraHeight;
        box.ascent += extraHeight / 2;
      }
      label.x = box.width + fontSize - anchor.x;
      label.y = line.y + (line.height - label.height) / 2 - anchor.y;
      box.width += fontSize + label.width;
    }
    const root = absoluteBox(box, 0, 0);
    return { root, width: root.width, height: root.height, lines };
  } finally {
    boundaryReuse = outerReuse;
    readonlyLayout = outerReadonly;
    suppressLocalLabels = outerLabels;
  }
}


function layoutNumberedFormula(
  doc: FormulaDoc, metrics: FormulaMetrics, options: FormulaLayoutOptions, maxWidth: number, fontSize: number,
  environment: Extract<FormulaNode, { type: 'multiline' }> | undefined,
): FormulaLayout {
  const displayMode = options.displayMode ?? true;
  const structured = environment && (isNumberingEnv(environment.env) || isCenteredEnv(environment.env) || environment.env === 'split')
    ? environment : undefined;
  const sourceRows: (readonly FormulaNode[])[] = structured ? structured.rows.map((row) => row.flatMap((cell) => cell.children)) : [[]];
  if (!structured) {
    let start = 0;
    for (const [index, node] of doc.root.children.entries()) {
      if (node.type !== 'cr') continue;
      sourceRows[sourceRows.length - 1] = doc.root.children.slice(start, index);
      sourceRows.push([]);
      start = index + 1;
    }
    sourceRows[sourceRows.length - 1] = doc.root.children.slice(start);
  }
  const labelsByRow = new Map<number, FormulaNumberingLabel>();
  const legacy = options.numbered === undefined && options.numberingLabels === undefined;
  if (options.numbered !== false) {
    const labels = options.numberingLabels ?? (!legacy || (structured && isNumberingEnv(structured.env))
      ? computeFormulaNumberingFromDoc(doc, options.display ?? 'block') : []);
    for (const label of labels) labelsByRow.set(label.rowIndex, label);
  }

  const knownTags = new Map<string, MeasuredBox>();
  const tags = sourceRows.map((row, index) => {
    const node = row.find((item) => item.type === 'formulaTag');
    if (!node) return undefined;
    const measured = layoutNode(node, fontSize, metrics, fontSize);
    measured.hiddenContent = options.numbered === false || (!legacy && labelsByRow.get(index)?.kind !== 'tag');
    knownTags.set(node.id, measured);
    return measured.hiddenContent ? undefined : measured;
  });
  const labelBoxes = sourceRows.map((_, index) => {
    const label = labelsByRow.get(index);
    if (tags[index]) return tags[index]?.children?.[0];
    if (label?.kind !== 'auto') return undefined;
    const id = doc.root.id + ':number:' + index;
    const glyph = layoutLabelGlyph(label.text, id + ':glyph', fontSize, metrics);
    glyph.alphabeticBaseline = glyph.ascent;
    return { kind: 'equationNumber' as const, nodeId: id, x: 0, y: 0,
      width: glyph.width, height: glyph.height, ascent: glyph.ascent, children: [glyph] };
  });
  const labelWidth = labelBoxes.reduce((width, label) => Math.max(width, label?.width ?? 0), 0);
  const labelBudget = new Map(labelBoxes.flatMap((label, index) =>
    label ? [[index, labelWidth + fontSize / 2] as const] : []));
  const softWidth = options.wrap === false ? Infinity : maxWidth;
  const soft = { wrap: options.wrap, labelBudget, knownTags };
  if (structured) {
    const centered = isCenteredEnv(structured.env);
    const cells = structured.rows.map((row, index) => row.map((cell) => layoutRow(
      cell, 'cell', fontSize, metrics, fontSize, centered && row.length === 1 ? softWidth : Infinity,
      undefined, undefined, !centered, undefined, false, false, displayMode, undefined,
      { ...soft, labelBudget: new Map([[0, labelBudget.get(index) ?? 0]]) },
    ).box));
    const multiline = layoutMultilineNode(structured, cells, fontSize, undefined, true);
    const rows: NumberedBodyRow[] = cells.map((row) => {
      const last = row.at(-1)!;
      const fragments = last.visualLines ?? [];
      const final = fragments.at(-1);
      const right = centered && row.length === 1 && final
        ? last.x + final.bodyRight
        : row.reduce((edge, cell) => Math.max(edge, cell.x + cell.width), 0);
      return {
        boxes: row, fragments: fragments.length || 1, right, baseline: last.y + (final?.baseline ?? last.ascent),
        bottom: Math.max(...row.map((cell) => cell.y + cell.height)), separateLabel: final?.labelOnSeparateLine,
      };
    });
    const attached = labelBoxes.map((box, index): NumberLabel | undefined => {
      if (!box) return undefined;
      const tag = tags[index];
      const cell = tag && cells[index].find((item) => item.children?.includes(tag));
      return { box, anchor: cell && tag ? { x: cell.x + tag.x, y: cell.y + tag.y } : undefined };
    });
    const placed = placeNumbering(multiline, rows, attached, options, maxWidth, fontSize, metrics, FORMULA_FONT_FAMILY);
    multiline.ascent = multiline.height / 2;
    const { box, lines } = layoutRow(doc.root, 'root', fontSize, metrics, fontSize, Infinity, undefined,
      undefined, false, undefined, false, false, displayMode, undefined, { topLevelBox: multiline });
    return { root: absoluteBox(box, 0, 0), width: box.width, height: box.height, lines, numberingGeometry: placed.geometry,
      externalDecoration: placed.external && absoluteBox(placed.external, multiline.x, multiline.y) };
  }

  const { box, lines } = layoutRow(doc.root, 'root', fontSize, metrics, fontSize, softWidth, undefined,
    undefined, false, undefined, false, false, displayMode, undefined, soft);
  const fragments = box.visualLines ?? [];
  const grouped = new Map<number, FormulaRowFragment[]>();
  for (const line of fragments) {
    const group = grouped.get(line.sourceRow);
    if (group) group.push(line);
    else grouped.set(line.sourceRow, [line]);
  }
  const rows: NumberedBodyRow[] = sourceRows.map((_, index) => {
    const group = grouped.get(index) ?? [];
    const first = group[0];
    const last = group.at(-1);
    return {
      boxes: first && last ? box.children!.slice(first.start, last.end + (box.children![last.end]?.kind === 'cr' ? 1 : 0)) : [],
      fragments: group.length, right: last?.bodyRight ?? box.width, baseline: last?.baseline ?? box.ascent,
      bottom: last ? last.y + last.height : box.height, separateLabel: last?.labelOnSeparateLine,
    };
  });
  const attached = labelBoxes.map((label, index): NumberLabel | undefined => {
    const tag = tags[index];
    return label && { box: label, anchor: tag && { x: tag.x, y: tag.y } };
  });
  const placed = placeNumbering(box, rows, attached, options, maxWidth, fontSize, metrics, FORMULA_FONT_FAMILY);
  // The same line table drives selection and caret hit-testing after label overflow.
  const movedLines = lines.map((line, index) => ({
    ...line, y: line.y + (placed.rowShifts[fragments[index]?.sourceRow ?? 0] ?? 0),
  }));
  return {
    root: absoluteBox(box, 0, 0), width: box.width, height: box.height, lines: movedLines,
    numberingGeometry: placed.geometry, externalDecoration: placed.external && absoluteBox(placed.external, 0, 0),
  };
}

function isRawApostrophe(node: FormulaNode | undefined): node is FormulaNode & { type: 'symbol'; value: "'" } {
  return node?.type === 'symbol' && !node.command && node.value === "'";
}

function layoutRow(
  row: FormulaRow,
  role: FormulaRowRole,
  legacyFontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  maxWidth = Number.POSITIVE_INFINITY,
  textStyle?: TextStyle,
  mathFamily?: MathFontFamily,
  leadingBinrel = false,
  middleHeight?: number,
  scriptStyle = false,
  hasClosingDelimiter = false,
  displayMode = true,
  declarationStyle?: DeclarationStyle,
  soft?: {
    wrap?: FormulaSoftWrap;
    labelBudget?: ReadonlyMap<number, number>;
    knownTags?: ReadonlyMap<string, MeasuredBox>;
    topLevelBox?: MeasuredBox;
  },
): { box: MeasuredBox; lines: FormulaVisualLine[] } {
  const fontSize = fontSizeForStyle(declarationStyle, rootFontSize, legacyFontSize);
  const box: MeasuredBox = { kind: 'row', nodeId: row.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  const nodes = row.children;
  const breaks = rowBreakControls(nodes);
  const followingIndices: number[] = [];
  let following = nodes.length;
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    followingIndices[index] = following;
    if (!isRowTransparent(nodes[index])) following = index;
  }
  const firstIndex = following;
  let previous = -1;
  const previousIndices: number[] = [];
  const sizes: number[] = [];
  const tightStyles: boolean[] = [];
  let active = declarationStyle;
  const legacyStyle = scriptStyle ? 'script' : displayMode ? 'display' : 'text';
  let secondQuote = false;
  const items = nodes.map((node, index) => {
    previousIndices[index] = previous;
    if (node.type === 'declaration') active = applyDeclaration(node.command, active, legacyStyle);
    else if (!isRowTransparent(node)) previous = index;
    const localSize = fontSizeForStyle(active, rootFontSize, fontSize);
    const localScript = active ? scriptMathStyle(active.style) : scriptStyle;
    const localDisplay = active ? active.style === 'display' : displayMode;
    sizes.push(localSize);
    tightStyles.push(localScript);
    const next = nodes[followingIndices[index]];
    if (textStyle && isRawApostrophe(node)) {
      const pair = secondQuote || isRawApostrophe(nodes[index + 1]);
      const typography = pair && textStyle.fontFamily === MONO_FAMILY ? "'"
        : pair ? '\u201D' : '\u2019'; // RIGHT DOUBLE / SINGLE QUOTATION MARK
      const item = layoutNode({ ...node, value: typography }, localSize, metrics, rootFontSize, textStyle, mathFamily, middleHeight,
        localScript, next, localDisplay, active);
      if (pair && textStyle.fontFamily !== MONO_FAMILY) {
        item.width /= 2;
        if (secondQuote) item.text = undefined;
        else item.textX = item.width;
      }
      secondQuote = pair && !secondQuote;
      return item;
    }
    secondQuote = false;
    if (soft?.topLevelBox?.nodeId === node.id) return soft.topLevelBox;
    const knownTag = soft?.knownTags?.get(node.id);
    if (knownTag) return knownTag;
    return layoutNode(node, localSize, metrics, rootFontSize, textStyle, mathFamily, middleHeight,
      localScript, next, localDisplay, active, maxWidth);
  });

  if (firstIndex === nodes.length && !nodes.some((node) => node.type === 'breakControl')) {
    box.width = fontSize * (role === 'root' ? 2.5 : 0.875);
    box.height = fontSize * 1.25;
    box.ascent = box.height / 2;
    const placeholder = { ...box, kind: 'placeholder' as const, placeholderRole: role };
    for (const item of items) item.y = box.ascent;
    box.children = [...items, placeholder];
    return { box, lines: [{ start: 0, end: items.length, y: 0, height: box.height }] };
  }
  const demotedBinaries = textStyle ? new Set<number>() : demotedBinaryIndices(nodes);
  const semantics = soft && Number.isFinite(maxWidth) && !textStyle ? smartRowBoundaries(nodes, demotedBinaries) : undefined;
  const configuredIndent = typeof soft?.wrap === 'object' ? soft.wrap.continuationIndent : undefined;
  const continuationIndent = configuredIndent !== undefined && Number.isFinite(configuredIndent) && configuredIndent >= 0
    ? configuredIndent : 12;
  const lines: FormulaRowFragment[] = [];
  let sourceRow = 0;
  let lineLimit = maxWidth;
  let separateLabel = false;
  let continuing = false;
  let start = 0;
  // 对齐单元格空组前缀技巧（5-P9 裁定 5）：行首 =/+ 等关系/二元符按二元口径参与
  // 左边间距（KaTeX 在每个 & 单元首 bin/rel 前置空 Ord 组同义）——探针 `a&=b`
  // 的 `=` 两侧间距与行内 `a=b` 同值。仅多行对齐单元启用（matrix 网格单元不受影响）。
  let width = 0;
  if (leadingBinrel && firstIndex < nodes.length && !demotedBinaries.has(firstIndex)) {
    const first = nodes[firstIndex];
    const firstClass = leftMathClassOfNode(first);
    if (firstClass === 'bin' || firstClass === 'rel') {
      width += mathRowGapEm(undefined, first, 'ord', firstClass, tightStyles[firstIndex])
        * sizes[firstIndex];
    }
  }
  let ascent = 0;
  let descent = 0;
  let y = 0;
  let left = 0;
  let right = width;
  let hasNegativeGlue = false;
  let noBreakEnd = -1;
  let explicitBreak: {
    index: number; width: number; left: number; right: number;
    ascent: number; descent: number; hasNegativeGlue: boolean;
  } | undefined;
  let semanticBreak: typeof explicitBreak;
  const lineGap = fontSize * 0.25;

  function gapBefore(index: number): number {
    const previousIndex = previousIndices[index];
    const previous = nodes[previousIndex];
    const current = nodes[index];
    if (textStyle || previous === undefined || previous.type === 'spacing'
      || current.type === 'spacing' || isRowTransparent(current)) return 0;
    const middleGap = middleHeight === undefined ? undefined : middleGapEm(previous, current);
    const leftClass = demotedBinaries.has(previousIndex) ? 'ord' : rightMathClassOfNode(previous);
    const rightClass = demotedBinaries.has(index) ? 'ord' : leftMathClassOfNode(current);
    return (middleGap ?? mathRowGapEm(previous, current, leftClass, rightClass, tightStyles[index]))
      * sizes[index];
  }

  function trailingGap(index: number): number {
    const current = nodes[index];
    if (textStyle || current.type !== 'symbol' || !isLowEllipsisCommand(current.command)) return 0;
    const next = nodes[followingIndices[index]];
    return (next === undefined ? hasClosingDelimiter : closesLowEllipsis(next)) ? sizes[index] / 6 : 0;
  }

  function groupEnd(index: number): number {
    let end = index;
    for (let cursor = index; cursor <= end; cursor++) {
      const priorEnd = end;
      end = Math.max(end, breaks.connected.get(cursor) ?? cursor, semantics?.connected.get(cursor) ?? cursor);
      if (cursor !== priorEnd) continue;
      const next = followingIndices[cursor];
      if (next < nodes.length && nodes[next].type !== 'cr'
        && (isNoBreakSpace(nodes[cursor]) || isNoBreakSpace(nodes[next])
          || (textStyle && !isOrdinaryTextSpace(nodes[cursor]) && !isOrdinaryTextSpace(nodes[next])))) {
        end = Math.max(end, next);
      }
    }
    return end;
  }

  function span(index: number, end: number, cursor = 0, min = 0, max = 0): number {
    for (let itemIndex = index; itemIndex <= end; itemIndex += 1) {
      const item = items[itemIndex];
      if (itemIndex > index) cursor += gapBefore(itemIndex);
      min = Math.min(min, cursor, cursor + item.width);
      max = Math.max(max, cursor, cursor + item.width);
      cursor += item.width + trailingGap(itemIndex);
    }
    return Math.max(max, cursor) - Math.min(min, cursor);
  }

  function startSource(index: number): void {
    const reserve = soft?.labelBudget?.get(sourceRow) ?? 0;
    const available = maxWidth - reserve;
    separateLabel = false;
    lineLimit = maxWidth;
    if (!reserve || !Number.isFinite(maxWidth)) return;
    if (available <= 0) {
      separateLabel = true;
      return;
    }
    for (let cursor = index; cursor < nodes.length && nodes[cursor].type !== 'cr'; cursor++) {
      if (isRowTransparent(nodes[cursor])) continue;
      const end = groupEnd(cursor);
      if (span(cursor, end) > available) {
        separateLabel = true;
        return;
      }
      cursor = end;
    }
    lineLimit = available;
  }

  function finishLine(end: number): void {
    if (ascent + descent === 0
      && items.slice(start, end).some((item) => item.horizontalSpacing || item.kind === 'declaration')) {
      ascent = Math.min(Number.MAX_SAFE_INTEGER, fontSize * 1.25) / 2;
      descent = ascent;
    }
    const height = ascent + descent;
    const shift = hasNegativeGlue ? -Math.min(left, width) : 0;
    for (let index = start; index < end; index += 1) {
      items[index].x += shift;
      items[index].y = y + ascent - items[index].ascent;
    }
    if (items[end]?.kind === 'cr') items[end].x += shift;
    const bodyRight = hasNegativeGlue ? Math.max(right, width) + shift : width;
    lines.push({ start, end, y, height, sourceRow, baseline: y + ascent, bodyRight, labelOnSeparateLine: separateLabel });
    if (start === 0) {
      box.ascent = ascent;
    }
    box.width = Math.max(box.width, hasNegativeGlue ? Math.max(right, width) + shift : width);
    box.height = y + height;
    y = box.height + lineGap;
    start = end;
    width = 0;
    left = 0;
    right = 0;
    hasNegativeGlue = false;
    ascent = 0;
    descent = 0;
    explicitBreak = undefined;
    semanticBreak = undefined;
  }

  startSource(0);
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    // 顶层 `\\` 换行节点（5-P9）：结束当前行；cr 占位零宽落当前行尾，
    // 下一行自 index+1 起、行首不加自动间距（与软换行同口径）。
    const current = nodes[index];
    // Keep the source and caret position without adding an atom to the line.
    if (isNumberingControl(current)) {
      item.x = width;
      continue;
    }
    const isCr = current.type === 'cr';
    if (isCr) {
      item.x = width;
      item.y = y + ascent;
      item.width = 0;
      item.height = 0;
      finishLine(index);
      start = index + 1;
      noBreakEnd = index;
      sourceRow++;
      continuing = false;
      startSource(start);
      continue;
    }
    const atStart = previousIndices[index] < start;
    if (atStart && continuing && !isRowTransparent(current) && semantics) {
      width = Math.max(0, Math.min(continuationIndent, lineLimit / 4, lineLimit - span(index, groupEnd(index))));
      right = width;
    }
    const beforeGap = width;
    if (index > noBreakEnd && !atStart && Math.max(right, width) - Math.min(left, width) <= lineLimit) {
      const position: NonNullable<typeof explicitBreak> = { index, width, left, right, ascent, descent, hasNegativeGlue };
      if (breaks.permitted.has(index)) explicitBreak = position;
      if (semantics?.preferred.has(index)) semanticBreak = position;
    }
    if (!atStart) width += gapBefore(index);
    const negativeGlue = item.horizontalSpacing === true && item.width < 0;
    if (!isRowTransparent(current) && index > noBreakEnd) {
      noBreakEnd = Number.isFinite(lineLimit) ? groupEnd(index) : index;
      const measureBounds = hasNegativeGlue || negativeGlue || noBreakEnd > index;
      if (!atStart && (measureBounds
        ? span(index, noBreakEnd, width, left, right) > lineLimit
        : width + item.width + trailingGap(index) > lineLimit)) {
        const breakpoint: typeof explicitBreak = explicitBreak ?? semanticBreak;
        const boundary = breakpoint?.index ?? index;
        if (breakpoint) ({ width, left, right, ascent, descent, hasNegativeGlue } = breakpoint);
        else width = beforeGap;
        finishLine(boundary);
        continuing = true;
        noBreakEnd = boundary - 1;
        index = boundary - 1;
        continue;
      }
    }
    item.x = width;
    width += item.width;
    hasNegativeGlue ||= negativeGlue;
    left = Math.min(left, item.x, width);
    right = Math.max(right, item.x, width);
    width += trailingGap(index);
    ascent = Math.max(ascent, item.ascent);
    descent = Math.max(descent, item.height - item.ascent);
  }
  finishLine(items.length);
  box.children = items;
  box.visualLines = lines;
  return { box, lines };
}

function isNoBreakSpace(node: FormulaNode): boolean {
  return node.type === 'spacing' && node.command === 'nobreakspace';
}

function isLowEllipsisCommand(command: string | undefined): boolean {
  return command === 'dots' || command === 'dotsc' || command === 'dotso';
}

/** A low ellipsis has explicit trailing glue before a closing delimiter or a period. */
function closesLowEllipsis(node: FormulaNode): boolean {
  if (node.type === 'delimiterSize') {
    return leftMathClassOfNode(node) === 'close' && getDelimiter(node.delimiter)?.glyph !== '';
  }
  if (node.type !== 'symbol') return false;
  if (node.command === undefined) return node.value === '.';
  return leftMathClassOfNode(node) === 'close' && getDelimiter('\\' + node.command) !== undefined;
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

function layoutNode(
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
      const paren = layoutNode({ type: 'symbol', id: node.id, value: '(' }, fontSize, metrics, rootFontSize, textStyle, mathFamily);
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
      const content = layoutNode({ type: 'symbol', id: node.id, value: 'n' }, fontSize, metrics, rootFontSize, actuarialStyle);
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
  if (node.type === 'function') {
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
  if (node.type === 'operator' || node.type === 'customOperator') {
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
    }, suppressLocalLabels);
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
    if (suppressLocalLabels) box.hiddenContent = true;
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
    // 重音：base 整字号布好，字形与定位由 accent 模块完成（宽体字形随 base 拉满）。
    const accent = getTextAccent(node.command);
    const accentStyle = accent ? textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const } : undefined;
    const baseBox = layoutRow(node.base, 'base', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, accentStyle, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box;
    collapseReadonlyDecorationPlaceholder(node, baseBox);
    return layoutAccentNode(node, baseBox, fontSize, metrics, accentStyle);
  }
  if (node.type === 'overunder') {
    // over/under：base 整字号、注记槽 0.68 倍字号布好，定位由 overunder 模块完成。
    const baseStyle = node.command === 'underbar'
      ? textStyle ?? { fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const }
      : undefined;
    const baseBox = layoutRow(node.base, 'base', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, baseStyle, mathFamily, false, innerMiddleHeight, scriptStyle, false, displayMode, activeStyle).box;
    collapseReadonlyDecorationPlaceholder(node, baseBox);
    const noteBox = node.note
      ? layoutRow(node.note, 'note', fontSize * 0.68, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false, innerMiddleHeight, true, false, displayMode, forScript(activeStyle)).box
      : undefined;
    return layoutOverUnderNode(node, baseBox, noteBox, fontSize, metrics);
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
    const variant = node.variant;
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
    case 'frac': {
      const [numerator, denominator] = slots;
      box.width = Math.max(numerator.width, denominator.width) + fontSize * 0.5;
      box.ruleY = numerator.height + fontSize * 0.3;
      numerator.x = (box.width - numerator.width) / 2;
      denominator.x = (box.width - denominator.width) / 2;
      denominator.y = box.ruleY + 1 + fontSize * 0.3;
      box.height = denominator.y + denominator.height;
      box.ascent = box.ruleY + 0.5;
      break;
    }
    case 'radical': {
      const index = node.index ? first : undefined;
      const body = slots.at(-1)!;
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
      break;
    }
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
    case 'scripts': {
      const base = first;
      if (node.base.children.length === 0 && isLiteralPrime(node.sup?.children[0])) {
        base.width = 0;
        base.children = [];
      }
      const sub = node.sub ? slots[1] : undefined;
      const sup = node.sup ? slots.at(-1) : undefined;
      placeSideScripts(box, base, sub, sup, fontSize);
      break;
    }
    case 'delimiters': {
      const openEntry = getDelimiter(node.open);
      const closeEntry = getDelimiter(node.close);
      if (openEntry === undefined || closeEntry === undefined) {
        throw new Error('unknown delimiter in layout: ' + node.open + ' / ' + node.close);
      }
      // T5-B1：组内含 `\middle` 时两遍布局——第一遍（slots）已量出内容高度，
      // 据此定目标高度；第二遍只给本组 body 传 middleHeight=targetHeight，
      // 中缀字形与左右同高拉伸。目标高度直接复用第一遍结果，**不得**用第二遍
      // body 高度重算或再叠加 0.2em（防膨胀漂移）；第二遍不再触发重排。
      // 无中缀路径保持原单遍结果（零几何 diff）。
      const middleTarget = node.stretchy && rowContainsMiddle(node.body)
        ? first.height + fontSize * 0.2
        : undefined;
      let body = first;
      if (middleTarget !== undefined) {
        // 第二遍：边界子树复用第一遍的盒（见 {@link boundaryReuse}），只重排本组
        // 直接受 middleHeight 影响的行；退出时恢复上一层复用表，不动外层两遍布局。
        const previousReuse = boundaryReuse;
        boundaryReuse = collectBoundaryBoxes(first);
        try {
          body = layoutRow(
            node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false,
            middleTarget, scriptStyle, closeEntry.glyph !== '', displayMode, activeStyle,
          ).box;
        } finally {
          boundaryReuse = previousReuse;
        }
      }
      if (body !== first) {
        box.children = [body];
      }
      const height = middleTarget ?? (node.stretchy ? body.height + fontSize * 0.2 : fontSize);
      if (!usesFontProvider(metrics) && isLegacyParenDelimiter(node.open) && isLegacyParenDelimiter(node.close)) {
        // 存量路径（`(`/`[` 组，含 \left/\right 伸缩）：SVG 路径绘制，几何与 5-I11 前逐位一致。
        const markWidth = fontSize * 0.3;
        const markY = Math.max(0, body.ascent - height / 2);
        body.y = Math.max(0, height / 2 - body.ascent);
        body.x = markWidth;
        box.width = body.width + markWidth * 2;
        box.height = Math.max(markY + height, body.y + body.height);
        box.ascent = body.y + body.ascent;
        box.marks = [
          { role: 'delimiter-open', path: delimiterPath(parenShape(node.open), 0, markWidth, markY, height, true) },
          {
            role: 'delimiter-close',
            path: delimiterPath(parenShape(node.close), box.width - markWidth, markWidth, markY, height, false),
          },
        ];
        break;
      }
      // 字形定界符（5-I11）：按字形度量布置，伸缩时按目标高度同比放大字号；
      // 左右两侧各自以组中线居中，字形由 draw 以 text 绘制。
      // T5-A：`.`（null delimiter）字形为空——零宽、不产生 mark/DOM text，仅保留占位。
      const targetHeight = node.stretchy ? height : undefined;
      const openGlyph = openEntry.glyph === ''
        ? emptyDelimiter(fontSize)
        : measureDelimiterGlyph(openEntry.glyph, fontSize, targetHeight, metrics, node.open);
      const closeGlyph = closeEntry.glyph === ''
        ? emptyDelimiter(fontSize)
        : measureDelimiterGlyph(closeEntry.glyph, fontSize, targetHeight, metrics, node.close);
      const glyphHeight = Math.max(openGlyph.height, closeGlyph.height);
      const center = Math.max(body.ascent, glyphHeight / 2);
      body.y = center - body.ascent;
      body.x = openGlyph.width;
      box.width = openGlyph.width + body.width + closeGlyph.width;
      box.height = Math.max(center + glyphHeight / 2, body.y + body.height);
      box.ascent = body.y + body.ascent;
      box.marks = [];
      if (openEntry.glyph !== '') {
        box.marks.push({
          role: 'delimiter-open',
          path: '',
          glyph: openEntry.glyph,
          glyphX: openGlyph.width / 2,
          glyphY: center,
          glyphFontSize: openGlyph.fontSize,
          glyphFontFamily: FORMULA_FONT_FAMILY,
          ...delimiterPaint(openGlyph),
        });
      }
      if (closeEntry.glyph !== '') {
        box.marks.push({
          role: 'delimiter-close',
          path: '',
          glyph: closeEntry.glyph,
          glyphX: box.width - closeGlyph.width / 2,
          glyphY: center,
          glyphFontSize: closeGlyph.fontSize,
          glyphFontFamily: FORMULA_FONT_FAMILY,
          ...delimiterPaint(closeGlyph),
        });
      }
      break;
    }
    case 'delimiterSize': {
      // 尺寸定界符原子（5-I11）：`\bigl(` 等，字形按 KaTeX sizeToMaxHeight 档位放大，
      // 单原子以字高中线对基线居半（与 symbol 叶同口径）。
      const entry = getSizeCommand(node.command);
      const delimiter = getDelimiter(node.delimiter);
      if (!entry || !delimiter) {
        throw new Error('unknown size delimiter in layout: \\' + node.command + node.delimiter);
      }
      // T5-A：`.` 为空字形定界符——零宽、无 text/DOM 字形，但保留尺寸盒高度。
      if (delimiter.glyph === '') {
        box.width = 0;
        box.height = fontSize * SIZE_TO_MAX_HEIGHT_EM[entry.level];
        box.ascent = box.height / 2;
        break;
      }
      const glyph = measureDelimiterGlyph(delimiter.glyph, fontSize, fontSize * SIZE_TO_MAX_HEIGHT_EM[entry.level], metrics, node.delimiter, entry.level);
      box.width = glyph.width;
      box.height = glyph.height;
      box.ascent = glyph.height / 2;
      box.text = delimiter.glyph;
      box.fontSize = glyph.fontSize;
      if (glyph.fontPaint) box.fontPaint = glyph.fontPaint;
      box.fontStyle = 'normal';
      box.fontFamily = FORMULA_FONT_FAMILY;
      break;
    }
    case 'middle': {
      // T5-B1：中缀定界符——与左右同高（middleHeight 由本层 delimiters 两遍布局传入）；
      // 边界内（\frac/矩阵/嵌套组）middleHeight 为 undefined → 自然字形高度。
      // `\middle.` 为空定界符（KaTeX makeNullDelimiter 口径）：零宽、无 text、不拉伸。
      const entry = getDelimiter(node.delimiter);
      if (entry === undefined) {
        throw new Error('unknown delimiter in layout: \\middle' + node.delimiter);
      }
      if (entry.glyph === '') {
        break;
      }
      const glyph = measureDelimiterGlyph(entry.glyph, fontSize, middleHeight, metrics, node.delimiter);
      box.width = glyph.width;
      box.height = glyph.height;
      box.ascent = glyph.height / 2;
      box.text = entry.glyph;
      box.fontSize = glyph.fontSize;
      if (glyph.fontPaint) box.fontPaint = glyph.fontPaint;
      box.fontStyle = 'normal';
      box.fontFamily = FORMULA_FONT_FAMILY;
      break;
    }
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

const EXPLICIT_FRACTION_STYLES: Readonly<Record<'0' | '1' | '2' | '3', MathStyle>> = {
  0: 'display',
  1: 'text',
  2: 'script',
  3: 'scriptscript',
};

function fractionStyle(node: FormulaFractionNode, style: DeclarationStyle | undefined): DeclarationStyle | undefined {
  if (!style) return undefined;
  const variant = node.variant;
  if (variant?.command === 'dbinom' || variant?.command === 'cfrac') return withStyle(style, 'display');
  if (variant?.command === 'tbinom') return withStyle(style, 'text');
  if (variant?.command === 'genfrac' && variant.style !== undefined) {
    return withStyle(style, EXPLICIT_FRACTION_STYLES[variant.style]);
  }
  return node.style ? withStyle(style, node.style) : style;
}

/** 旧路径可绘制的 4 个字面定界符（`(`/`)`/`[`/`]`）。 */
function isLegacyParenDelimiter(delimiter: string): delimiter is '(' | ')' | '[' | ']' {
  return delimiter === '(' || delimiter === ')' || delimiter === '[' || delimiter === ']';
}

/** `\middle` 两侧的固定间距（KaTeX `lspace/rspace="0.05em"`，T5-B1）。 */
const MIDDLE_GAP_EM = 0.05;

/**
 * T5-B1：中缀搜集与 `middleHeight` 透传的共同边界——`\frac` 实参、矩阵类
 * （matrix/multiline/substack）与嵌套 `delimiters`。KaTeX 在这些上下文里的
 * `\middle` 合法但不取外层伸缩高度、上下文间距 0em（§7.1 oracle），故两处
 * 判定共用同一张边界表，避免搜集与透传口径漂移。
 */
function isMiddleBoundary(node: FormulaNode): boolean {
  switch (node.type) {
    case 'cd':
    case 'frac':
    case 'matrix':
    case 'multiline':
    case 'substack':
    case 'delimiters':
      return true;
    default:
      return false;
  }
}

/** 行内是否含 `\middle` 原子（不穿透 {@link isMiddleBoundary} 边界）。 */
function rowContainsMiddle(row: FormulaRow): boolean {
  return row.children.some((child) => nodeContainsMiddle(child));
}

function nodeContainsMiddle(node: FormulaNode): boolean {
  if (node.type === 'middle') {
    return true;
  }
  if (isMiddleBoundary(node)) {
    return false;
  }
  return getChildRows(node).some(({ row }) => rowContainsMiddle(row));
}

/** `\middle` 是否有可见字形（`\middle.` 为空定界符，不加 0.05em）。 */
function isVisibleMiddle(node: FormulaNode): boolean {
  return node.type === 'middle' && (getDelimiter(node.delimiter)?.glyph ?? '') !== '';
}

/**
 * T5-B1：以单一可见 `\middle` 为底的 `scripts` 节点（`\middle|^{2}`、`\middle|_2`）。
 * 角标把中缀包进 `scripts`，行缝判定拿到的邻居是这个节点而不是 middle 本身；
 * 不识别就会漏掉两侧 0.05em（qa 实测 32 px 下两侧皆 0）。
 */
function scriptsBaseIsVisibleMiddle(node: FormulaNode): boolean {
  const base = node.type === 'scripts' ? onlyMathAtom(node.base) : undefined;
  return base !== undefined && isVisibleMiddle(base);
}

/** 该原子在行缝上是否代表一个可见 `\middle`（裸中缀或挂角标的中缀）。 */
function isVisibleMiddleEdge(node: FormulaNode): boolean {
  return isVisibleMiddle(node) || scriptsBaseIsVisibleMiddle(node);
}

/** T5-B1：相邻原子含可见 `\middle` 时两侧各 0.05em；否则交回通用类间距表。 */
function middleGapEm(previous: FormulaNode, current: FormulaNode): number | undefined {
  return isVisibleMiddleEdge(previous) || isVisibleMiddleEdge(current) ? MIDDLE_GAP_EM : undefined;
}

/** 路径形状按开/闭对称归一：`)` 同 `(`，`]` 同 `[`（left 标志决定镜像）。 */
function parenShape(delimiter: '(' | ')' | '[' | ']'): '(' | '[' {
  return delimiter === '(' || delimiter === ')' ? '(' : '[';
}

/**
 * 字形定界符度量：按基础字号量自然字形；给目标高度（伸缩/尺寸档）时按高度
 * 同比放大字号，返回缩放后的字号与度量。
 */
function measureDelimiterGlyph(
  glyph: string,
  baseFontSize: number,
  targetHeight: number | undefined,
  metrics: FormulaMetrics,
  command: string,
  level?: 1 | 2 | 3 | 4,
): DelimiterGlyph {
  const style = { fontSize: baseFontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
  const sizeLevel = level ?? (targetHeight === undefined ? undefined : delimiterLevel(targetHeight / baseFontSize));
  const request = { role: 'delimiter' as const, command, sizeLevel };
  const natural = measureGlyph(metrics, glyph, style, request);
  const run = natural.fontPaint?.run;
  const ink = run?.metrics.ink;
  const extent = ink ? (ink.bottom - ink.top) * baseFontSize : natural.height;
  const scaledFontSize = targetHeight !== undefined && extent > 0 && targetHeight > extent
    ? baseFontSize * targetHeight / extent : baseFontSize;
  if (run) {
    const scaled = scaleFontRun(run, scaledFontSize);
    if (!ink) return { ...scaled, fontSize: scaledFontSize };
    const height = (ink.bottom - ink.top) * scaledFontSize;
    return { width: scaled.width, height, fontSize: scaledFontSize,
      fontPaint: { run, baseline: -ink.top * scaledFontSize } };
  }
  const scaled = scaledFontSize === baseFontSize ? natural
    : measureSystemGlyph(metrics, glyph, { ...style, fontSize: scaledFontSize }, natural.fontPaint?.requiredFaceId);
  return { ...scaled, fontSize: scaledFontSize };
}

interface DelimiterGlyph {
  width: number;
  height: number;
  fontSize: number;
  fontPaint?: FontPaint;
}

function emptyDelimiter(fontSize: number): DelimiterGlyph {
  return { width: 0, height: 0, fontSize };
}

function delimiterLevel(heightEm: number): 1 | 2 | 3 | 4 {
  if (heightEm <= SIZE_TO_MAX_HEIGHT_EM[1]) return 1;
  if (heightEm <= SIZE_TO_MAX_HEIGHT_EM[2]) return 2;
  return heightEm <= SIZE_TO_MAX_HEIGHT_EM[3] ? 3 : 4;
}

function delimiterPaint(glyph: DelimiterGlyph): { fontPaint?: FontPaint } {
  return glyph.fontPaint
    ? { fontPaint: { ...glyph.fontPaint, baseline: glyph.fontPaint.baseline - glyph.height / 2 } }
    : {};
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

function fractionDelimiter(
  delimiter: string | undefined, left: boolean, fontSize: number, height: number, metrics: FormulaMetrics,
): { width: number; height: number; mark(x: number, center: number): FormulaLayoutMark } | undefined {
  if (!delimiter) return undefined;
  const role = left ? 'delimiter-open' : 'delimiter-close';
  if (!usesFontProvider(metrics) && isLegacyParenDelimiter(delimiter)) {
    const width = fontSize * 0.3;
    return {
      width, height,
      mark: (x, center) => ({ role, path: delimiterPath(parenShape(delimiter), x, width, center - height / 2, height, left) }),
    };
  }
  const glyph = getDelimiter(delimiter)!.glyph;
  const measured = measureDelimiterGlyph(glyph, fontSize, height, metrics, delimiter);
  return {
    width: measured.width, height: Math.max(height, measured.height),
    mark: (x, center) => ({
      role, path: '', glyph, glyphX: x + measured.width / 2, glyphY: center, glyphFontSize: measured.fontSize,
      glyphFontFamily: FORMULA_FONT_FAMILY,
      ...delimiterPaint(measured),
    }),
  };
}

function delimiterPath(open: '(' | '[', x: number, width: number, y: number, height: number, left: boolean): string {
  const outer = x + width * (left ? 0.16 : 0.84);
  const inner = x + width * (left ? 0.84 : 0.16);
  const start = 'M ' + inner + ' ' + (y + 1);
  if (open === '[') {
    return start + ' H ' + outer + ' V ' + (y + height - 1) + ' H ' + inner;
  }
  const control = x + width * (left ? -0.12 : 1.12);
  return start + ' Q ' + control + ' ' + (y + height / 2) + ' ' + inner + ' ' + (y + height - 1);
}

function collapseReadonlyDecorationPlaceholder(node: FormulaNode, baseBox: MeasuredBox): void {
  if (!readonlyLayout || !baseBox.children?.some((child) => child.kind === 'placeholder')) return;
  if (!hasGeometricDecoration(node) && !(node.type === 'accent' && getTextAccent(node.command))) return;
  baseBox.width = 0;
  baseBox.children = baseBox.children.filter((child) => child.kind !== 'placeholder');
}

function layoutLabelGlyph(text: string, nodeId: string, fontSize: number, metrics: FormulaMetrics): MeasuredBox {
  const style = { fontSize, fontFamily: FORMULA_FONT_FAMILY, fontStyle: 'normal' as const };
  const dimension = measureGlyph(metrics, text, style, { role: 'label' });
  return { kind: 'symbol', nodeId, x: 0, y: 0, ...dimension, text, ...style };
}

function absoluteBox(box: MeasuredBox, parentX: number, parentY: number): FormulaLayoutBox {
  const { x, y, children, ruleY, visualLines, ...rest } = box;
  void visualLines;
  const left = x + parentX;
  const top = y + parentY;
  return {
    ...rest,
    x: left,
    y: top,
    children: children?.map((child) => absoluteBox(child, left, top)),
    ruleY: ruleY === undefined ? undefined : top + ruleY,
  };
}
