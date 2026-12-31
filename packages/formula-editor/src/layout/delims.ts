import { getDelimiter, getSizeCommand, SIZE_TO_MAX_HEIGHT_EM } from '../kernel/delimiters';
import { getChildRows } from '../kernel/nodes';
import type { FormulaNode, FormulaRow, MathFontFamily } from '../kernel/types';
import { FORMULA_FONT_FAMILY } from './constants';
import type { LayoutContext, MeasuredBox } from './context';
import type { DeclarationStyle } from './declarations';
import type { FontPaint } from './font-types';
import { onlyMathAtom } from './spacing';
import { measureGlyph, measureSystemGlyph, scaleFontRun, usesFontProvider } from './typography';
import type { FormulaLayoutMark, FormulaMetrics } from './types';

export function layoutDelimiterGroup(
  context: Pick<LayoutContext, 'layoutRow' | 'boundaryReuse'>,
  node: Extract<FormulaNode, { type: 'delimiters' }>,
  box: MeasuredBox,
  first: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
  rootFontSize: number,
  mathFamily: MathFontFamily | undefined,
  scriptStyle: boolean,
  displayMode: boolean,
  activeStyle: DeclarationStyle | undefined,
): void {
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
    // 第二遍：边界子树复用第一遍的盒（见 LayoutContext.boundaryReuse），只重排本组
    // 直接受 middleHeight 影响的行；退出时恢复上一层复用表，不动外层两遍布局。
    const previousReuse = context.boundaryReuse;
    context.boundaryReuse = collectBoundaryBoxes(first);
    try {
      body = context.layoutRow(
        node.body, 'body', fontSize, metrics, rootFontSize, Number.POSITIVE_INFINITY, undefined, mathFamily, false,
        middleTarget, scriptStyle, closeEntry.glyph !== '', displayMode, activeStyle,
      ).box;
    } finally {
      context.boundaryReuse = previousReuse;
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
    return;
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
}

export function layoutSizedDelimiter(
  node: Extract<FormulaNode, { type: 'delimiterSize' }>,
  box: MeasuredBox,
  fontSize: number,
  metrics: FormulaMetrics,
): void {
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
    return;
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
}

export function layoutMiddle(
  node: Extract<FormulaNode, { type: 'middle' }>,
  box: MeasuredBox,
  fontSize: number,
  middleHeight: number | undefined,
  metrics: FormulaMetrics,
): void {
  // T5-B1：中缀定界符——与左右同高（middleHeight 由本层 delimiters 两遍布局传入）；
  // 边界内（\frac/矩阵/嵌套组）middleHeight 为 undefined → 自然字形高度。
  // `\middle.` 为空定界符（KaTeX makeNullDelimiter 口径）：零宽、无 text、不拉伸。
  const entry = getDelimiter(node.delimiter);
  if (entry === undefined) {
    throw new Error('unknown delimiter in layout: \\middle' + node.delimiter);
  }
  if (entry.glyph === '') {
    return;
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
}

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
export function isMiddleBoundary(node: FormulaNode): boolean {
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
export function middleGapEm(previous: FormulaNode, current: FormulaNode): number | undefined {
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

export function fractionDelimiter(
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
