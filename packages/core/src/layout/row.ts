import { getDelimiter } from '../kernel/delimiters';
import { isNumberingControl } from '../kernel/multiline-env';
import { isOrdinaryTextSpace } from '../kernel/text';
import type { FormulaNode, FormulaRow, FormulaRowRole, MathFontFamily } from '../kernel/types';
import { isRowTransparent, rowBreakControls } from './break-controls';
import type { MeasureNode, MeasuredBox, RowOptions } from './context';
import { applyDeclaration, fontSizeForStyle, scriptMathStyle, type DeclarationStyle } from './declarations';
import { middleGapEm } from './delims';
import { demotedBinaryIndices, isLowEllipsisCommand, leftMathClassOfNode, mathRowGapEm, rightMathClassOfNode } from './spacing';
import { MONO_FAMILY, type TextStyle } from './text';
import type { FormulaMetrics, FormulaRowFragment, FormulaVisualLine } from './types';
import { smartRowBoundaries } from './wrap';

function isRawApostrophe(node: FormulaNode | undefined): node is FormulaNode & { type: 'symbol'; value: "'" } {
  return node?.type === 'symbol' && !node.command && node.value === "'";
}

export function layoutRow(
  layoutNode: MeasureNode,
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
  soft?: RowOptions,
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
    // A vacant base/body should reserve the same vertical space as ordinary math.
    // Otherwise inserting its first glyph changes the baseline of adjacent content.
    const reference = role === 'base' || role === 'body'
      ? layoutNode({ type: 'symbol', id: row.id, value: 'x' }, fontSize, metrics, rootFontSize,
        textStyle, mathFamily, middleHeight, scriptStyle, undefined, displayMode, declarationStyle)
      : undefined;
    box.height = reference?.height || fontSize * 1.25;
    box.ascent = reference?.height ? reference.ascent : box.height / 2;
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
  // 对齐单元格空组前缀技巧行首 =/+ 等关系/二元符按二元口径参与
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
    // 顶层 `\\` 换行节点：结束当前行；cr 占位零宽落当前行尾，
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

/** A low ellipsis has explicit trailing glue before a closing delimiter or a period. */
function closesLowEllipsis(node: FormulaNode): boolean {
  if (node.type === 'delimiterSize') {
    return leftMathClassOfNode(node) === 'close' && getDelimiter(node.delimiter)?.glyph !== '';
  }
  if (node.type !== 'symbol') return false;
  if (node.command === undefined) return node.value === '.';
  return leftMathClassOfNode(node) === 'close' && getDelimiter('\\' + node.command) !== undefined;
}
